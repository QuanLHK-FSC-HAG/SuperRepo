import { afterEach, describe, expect, it, vi } from "vitest";

import {
  depthToReportType,
  getResearchAdapter,
  normalizeWorkerUrl,
  type ResearchDepth,
} from "./gpt-researcher";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("getResearchAdapter — trạng thái cấu hình", () => {
  it("chưa cấu hình khi thiếu GPT_RESEARCHER_API_URL, không có runTask", () => {
    const adapter = getResearchAdapter({});
    expect(adapter.config.status).toBe("not-configured");
    expect(adapter.runTask).toBeUndefined();
  });

  it("chưa cấu hình khi URL chỉ có khoảng trắng", () => {
    const adapter = getResearchAdapter({ GPT_RESEARCHER_API_URL: "   " });
    expect(adapter.config.status).toBe("not-configured");
    expect(adapter.runTask).toBeUndefined();
  });

  it("đã cấu hình khi có URL, có runTask", () => {
    const adapter = getResearchAdapter({
      GPT_RESEARCHER_API_URL: "http://localhost:8000",
    });
    expect(adapter.config.status).toBe("configured");
    expect(typeof adapter.runTask).toBe("function");
  });

  it("không gọi fetch khi chưa cấu hình (không có hàm nào để gọi)", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const adapter = getResearchAdapter({});
    expect(adapter.runTask).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("normalizeWorkerUrl", () => {
  it("bỏ dấu / cuối URL", () => {
    expect(normalizeWorkerUrl("http://localhost:8000///")).toBe(
      "http://localhost:8000",
    );
  });
});

describe("depthToReportType", () => {
  it.each([
    ["short", "research_report"],
    ["medium", "detailed_report"],
    ["deep", "deep"],
  ] as [ResearchDepth, string][])("độ sâu %s → report_type %s", (depth, expected) => {
    expect(depthToReportType(depth)).toBe(expected);
  });
});

describe("runTask — gọi worker", () => {
  it("POST đúng endpoint/body của worker và trả báo cáo + nguồn", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        report: "# Báo cáo\nNội dung.",
        sources: [
          "https://example.com/a",
          { url: "https://example.com/b", title: "Bài B" },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const adapter = getResearchAdapter({
      GPT_RESEARCHER_API_URL: "http://worker:8000/",
    });
    const result = await adapter.runTask!({
      topic: "AI trong giáo dục",
      depth: "medium",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://worker:8000/api/research");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      task: "AI trong giáo dục",
      report_type: "detailed_report",
      report_source: "web",
      tone: "objective",
    });
    expect(result.report).toContain("# Báo cáo");
    expect(result.sources).toEqual([
      { url: "https://example.com/a" },
      { url: "https://example.com/b", title: "Bài B" },
    ]);
  });

  it("poll khi worker trả task_id, tới khi completed thì trả báo cáo", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ task_id: "task-1", status: "running" }))
      .mockResolvedValueOnce(jsonResponse({ status: "running" }))
      .mockResolvedValueOnce(
        jsonResponse({
          status: "completed",
          report: "Báo cáo xong.",
          sources: [{ url: "https://example.com/c" }],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const adapter = getResearchAdapter({
      GPT_RESEARCHER_API_URL: "http://worker:8000",
    });
    const stages: string[] = [];
    const result = await adapter.runTask!(
      { topic: "Chủ đề dài", depth: "deep" },
      (p) => stages.push(p.stage),
      { pollIntervalMs: 0 },
    );

    expect(result.report).toBe("Báo cáo xong.");
    expect(result.sources).toEqual([{ url: "https://example.com/c" }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const pollUrl = fetchMock.mock.calls[2]![0] as string;
    expect(pollUrl).toBe("http://worker:8000/api/research/task-1");
    expect(stages.length).toBeGreaterThan(0);
  });

  it("ném lỗi tiếng Việt khi worker báo failed", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ task_id: "task-2", status: "running" }))
      .mockResolvedValueOnce(
        jsonResponse({ status: "failed", error: "Worker hết quota." }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const adapter = getResearchAdapter({
      GPT_RESEARCHER_API_URL: "http://worker:8000",
    });
    await expect(
      adapter.runTask!({ topic: "X", depth: "short" }, undefined, {
        pollIntervalMs: 0,
      }),
    ).rejects.toThrow("Worker hết quota.");
  });

  it("ném lỗi khi không kết nối được tới worker", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("fetch failed");
    });
    vi.stubGlobal("fetch", fetchMock);

    const adapter = getResearchAdapter({
      GPT_RESEARCHER_API_URL: "http://worker:8000",
    });
    await expect(
      adapter.runTask!({ topic: "X", depth: "short" }),
    ).rejects.toThrow("Không kết nối được tới worker nghiên cứu");
  });

  it("ném lỗi khi chủ đề trống", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const adapter = getResearchAdapter({
      GPT_RESEARCHER_API_URL: "http://worker:8000",
    });
    await expect(
      adapter.runTask!({ topic: "   ", depth: "short" }),
    ).rejects.toThrow("không được để trống");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
