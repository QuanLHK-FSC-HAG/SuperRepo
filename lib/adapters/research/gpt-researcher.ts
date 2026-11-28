/**
 * lib/adapters/research/gpt-researcher.ts — Adapter gọi GPT Researcher worker ngoài.
 *
 * QUAN TRỌNG — worker chạy ở đâu:
 * - GPT Researcher là agent Python (FastAPI), KHÔNG chạy được trên Vercel
 *   (quyết định kiến trúc Giai đoạn 0: module nặng tách thành adapter tùy chọn).
 * - Worker chạy ngoài (máy chủ riêng / VPS / máy local), repo gốc
 *   `assafelovic/gpt-researcher`, chạy bằng:
 *   `python -m uvicorn backend.server.server:app --port 8000`
 * - Adapter này CHỈ fetch HTTP tới worker qua `GPT_RESEARCHER_API_URL`
 *   (vd: `http://localhost:8000` khi dev, hoặc URL public của worker khi
 *   triển khai). Không có URL thì adapter ở trạng thái `not-configured` và
 *   KHÔNG gọi fetch — UI/API trả 503 "chưa cấu hình worker nghiên cứu",
 *   KHÔNG BAO GIỜ trả báo cáo giả.
 *
 * API của worker (theo `ResearchRequest` trong `backend/server/server.py`
 * của repo gpt-researcher):
 * - POST `{base}/api/research` — body:
 *   `{ task, report_type, report_source: "web", tone: "objective" }`
 *   với `report_type` ∈ `research_report | detailed_report | deep | ...`
 * - Worker có thể trả đồng bộ `{ report, sources }`, hoặc bất đồng bộ
 *   `{ task_id, status }` — khi đó adapter poll
 *   GET `{base}/api/research/{task_id}` tới khi `status` là
 *   `completed` (có `report`) hoặc `failed` (có `error`).
 * - Tiến độ giữa chừng worker đẩy qua WebSocket `/ws` — adapter này không
 *   giữ socket (route API chạy ngắn hạn), nên chỉ báo tiến độ qua callback
 *   `onProgress` ở các mốc: đã gửi task → đang chờ worker → hoàn thành.
 *
 * Mọi key/secret của worker (LLM key, Tavily...) nằm Ở PHÍA WORKER,
 * không nằm trong repo này.
 */

import type { AdapterConfig } from "@/lib/adapters/types";

/** Độ sâu nghiên cứu mà UI cho người dùng chọn. */
export type ResearchDepth = "short" | "medium" | "deep";

export const RESEARCH_DEPTH_LABELS: Record<ResearchDepth, string> = {
  short: "Ngắn",
  medium: "Vừa",
  deep: "Sâu",
};

/**
 * Ánh xạ độ sâu của SuperRepo sang `report_type` của GPT Researcher:
 * - short  → `research_report`  (báo cáo ngắn, nhanh)
 * - medium → `detailed_report`  (báo cáo chi tiết)
 * - deep   → `deep`             (nghiên cứu sâu, lâu nhất)
 */
export function depthToReportType(depth: ResearchDepth): string {
  switch (depth) {
    case "short":
      return "research_report";
    case "medium":
      return "detailed_report";
    case "deep":
      return "deep";
  }
}

export function isResearchDepth(value: unknown): value is ResearchDepth {
  return value === "short" || value === "medium" || value === "deep";
}

export interface ResearchSource {
  url: string;
  title?: string;
}

export interface ResearchResult {
  /** Báo cáo Markdown đầy đủ do worker trả về. */
  report: string;
  /** Nguồn tham khảo worker đã dùng (URL + tiêu đề nếu có). */
  sources: ResearchSource[];
}

export interface ResearchTaskInput {
  topic: string;
  depth: ResearchDepth;
}

export type ResearchTaskStatus = "pending" | "running" | "completed" | "failed";

export interface ResearchTask extends ResearchTaskInput {
  id: string;
  status: ResearchTaskStatus;
  report?: string;
  sources: ResearchSource[];
  /** Thông báo lỗi tiếng Việt khi status = "failed". */
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchProgress {
  /** Giai đoạn hiện tại, hiển thị cho người dùng. */
  stage: string;
  /** % hoàn thành nếu worker báo (không có thì để undefined). */
  percent?: number;
}

export type ResearchProgressCallback = (progress: ResearchProgress) => void;

/** Tùy chọn chạy — chỉ dùng để test rút ngắn thời gian chờ poll. */
export interface ResearchRunOptions {
  pollIntervalMs?: number;
  maxPolls?: number;
}

export interface ResearchAdapter {
  config: AdapterConfig;
  /**
   * Chạy một tác vụ nghiên cứu qua worker. Chỉ có khi worker đã cấu hình
   * (`config.status === "configured"`); chưa cấu hình thì `undefined` và
   * code gọi PHẢI trả 503 thay vì gọi hàm này.
   */
  runTask?: (
    input: ResearchTaskInput,
    onProgress?: ResearchProgressCallback,
    opts?: ResearchRunOptions,
  ) => Promise<ResearchResult>;
}

type EnvLike = Record<string, string | undefined>;

/** Bỏ `/` cuối của URL để nối path không bị `//`. */
export function normalizeWorkerUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

/**
 * Đọc cấu hình adapter từ biến môi trường (đọc LÚC REQUEST, không đọc lúc
 * import/build để app vẫn build được khi chưa có worker).
 */
export function getResearchAdapter(env: EnvLike = process.env): ResearchAdapter {
  const rawUrl = env.GPT_RESEARCHER_API_URL?.trim() ?? "";
  if (!rawUrl) {
    return {
      config: {
        status: "not-configured",
        reason:
          "Chưa cấu hình worker nghiên cứu (thiếu GPT_RESEARCHER_API_URL). GPT Researcher chạy Python + FastAPI ngoài Vercel, cần triển khai worker riêng rồi trỏ URL tới đó.",
      },
    };
  }

  const baseUrl = normalizeWorkerUrl(rawUrl);
  return {
    config: {
      status: "configured",
      reason: `Đã cấu hình worker nghiên cứu tại ${baseUrl}.`,
    },
    runTask: (input, onProgress, opts) =>
      runResearchTask(baseUrl, input, onProgress, opts),
  };
}

/** Số lần poll tối đa khi worker chạy bất đồng bộ: 120 lần × 5s ≈ 10 phút. */
const MAX_POLLS = 120;
const POLL_INTERVAL_MS = 5_000;

function toSources(raw: unknown): ResearchSource[] {
  if (!Array.isArray(raw)) return [];
  const out: ResearchSource[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      out.push({ url: item.trim() });
    } else if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      const url = typeof rec.url === "string" ? rec.url.trim() : "";
      const title = typeof rec.title === "string" ? rec.title.trim() : undefined;
      if (url) out.push({ url, title });
    }
  }
  return out;
}

async function postJson(
  url: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // Nghiên cứu sâu có thể mất vài phút — cho mỗi request 60s, poll sẽ tiếp tục.
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Không kết nối được tới worker nghiên cứu. Kiểm tra GPT_RESEARCHER_API_URL và worker có đang chạy không. (${message})`,
    );
  }
  if (!res.ok) {
    throw new Error(
      `Worker nghiên cứu trả lỗi HTTP ${res.status}. Kiểm tra worker và thử lại.`,
    );
  }
  const data: unknown = await res.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Worker nghiên cứu trả về dữ liệu không đúng định dạng.");
  }
  return data as Record<string, unknown>;
}

async function getJson(url: string): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Không kết nối được tới worker nghiên cứu. (${message})`);
  }
  if (!res.ok) {
    throw new Error(
      `Worker nghiên cứu trả lỗi HTTP ${res.status} khi kiểm tra tiến độ.`,
    );
  }
  const data: unknown = await res.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Worker nghiên cứu trả về dữ liệu không đúng định dạng.");
  }
  return data as Record<string, unknown>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runResearchTask(
  baseUrl: string,
  input: ResearchTaskInput,
  onProgress?: ResearchProgressCallback,
  opts?: ResearchRunOptions,
): Promise<ResearchResult> {
  const topic = input.topic.trim();
  if (!topic) throw new Error("Chủ đề nghiên cứu không được để trống.");

  onProgress?.({ stage: "Đã gửi chủ đề cho worker nghiên cứu…" });
  const data = await postJson(`${baseUrl}/api/research`, {
    task: topic,
    report_type: depthToReportType(input.depth),
    report_source: "web",
    tone: "objective",
  });

  // Trường hợp 1 — worker trả báo cáo ngay (đồng bộ).
  if (typeof data.report === "string" && data.report.trim()) {
    onProgress?.({ stage: "Đã nhận báo cáo.", percent: 100 });
    return { report: data.report, sources: toSources(data.sources) };
  }

  // Trường hợp 2 — worker chạy nền, trả id tác vụ để poll.
  const taskId =
    typeof data.task_id === "string"
      ? data.task_id
      : typeof data.id === "string"
        ? data.id
        : "";
  if (!taskId) {
    throw new Error(
      "Worker nghiên cứu trả về dữ liệu thiếu báo cáo và thiếu mã tác vụ.",
    );
  }

  const maxPolls = opts?.maxPolls ?? MAX_POLLS;
  const pollIntervalMs = opts?.pollIntervalMs ?? POLL_INTERVAL_MS;
  for (let i = 0; i < maxPolls; i++) {
    onProgress?.({
      stage: "Worker đang nghiên cứu… (có thể mất vài phút)",
      percent: Math.min(90, Math.round(((i + 1) / maxPolls) * 90)),
    });
    await sleep(pollIntervalMs);
    const status = await getJson(`${baseUrl}/api/research/${taskId}`);
    const state = typeof status.status === "string" ? status.status : "";
    if (state === "completed") {
      if (typeof status.report === "string" && status.report.trim()) {
        onProgress?.({ stage: "Đã nhận báo cáo.", percent: 100 });
        return { report: status.report, sources: toSources(status.sources) };
      }
      throw new Error("Worker báo hoàn thành nhưng không trả báo cáo.");
    }
    if (state === "failed" || state === "error") {
      const detail =
        typeof status.error === "string" && status.error.trim()
          ? status.error
          : "Worker nghiên cứu báo lỗi.";
      throw new Error(detail);
    }
    // Các trạng thái khác (pending/running/...) thì poll tiếp.
  }
  throw new Error(
    "Worker nghiên cứu chạy quá 10 phút chưa xong. Thử lại sau hoặc giảm độ sâu.",
  );
}
