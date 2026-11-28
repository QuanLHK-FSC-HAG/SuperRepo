import { describe, expect, it, vi } from "vitest";

import {
  exportItemMarkdown,
  loadResearchItems,
  RESEARCH_ITEMS_STORAGE_KEY,
  saveResearchItems,
} from "./store";
import {
  createResearchItem,
  updateResearchItem,
  type ResearchItem,
} from "./types";

/** localStorage giả lập trong bộ nhớ cho môi trường test (node). */
function installMemoryStorage(initial?: Record<string, string>) {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  } satisfies Storage;
  vi.stubGlobal("localStorage", storage);
  return data;
}

const sampleItem: ResearchItem = {
  id: "item-1",
  title: "So sánh hai mô hình tóm tắt",
  type: "document",
  content: "Nội dung thử nghiệm.",
  createdAt: "2026-11-20T09:00:00.000Z",
  updatedAt: "2026-11-20T10:00:00.000Z",
};

describe("exportItemMarkdown", () => {
  it("xuất đúng định dạng: tiêu đề H1, meta, rồi nội dung", () => {
    const md = exportItemMarkdown(sampleItem);
    expect(md).toBe(
      [
        "# So sánh hai mô hình tóm tắt",
        "",
        "- Loại: Tài liệu",
        "- Tạo lúc: 2026-11-20T09:00:00.000Z",
        "- Cập nhật lúc: 2026-11-20T10:00:00.000Z",
        "",
        "Nội dung thử nghiệm.",
        "",
      ].join("\n"),
    );
  });

  it("dùng nhãn tiếng Việt đúng với từng loại mục", () => {
    expect(exportItemMarkdown({ ...sampleItem, type: "matrix" })).toContain(
      "- Loại: Ma trận đề",
    );
    expect(exportItemMarkdown({ ...sampleItem, type: "task" })).toContain(
      "- Loại: Nhiệm vụ",
    );
  });
});

describe("loadResearchItems", () => {
  it("trả mảng rỗng khi chưa có dữ liệu", () => {
    installMemoryStorage();
    expect(loadResearchItems()).toEqual([]);
  });

  it("dữ liệu hỏng (JSON lỗi) trả mảng rỗng, không ném lỗi", () => {
    installMemoryStorage({ [RESEARCH_ITEMS_STORAGE_KEY]: "{khong-phai-json" });
    expect(loadResearchItems()).toEqual([]);
  });

  it("dữ liệu không phải mảng trả mảng rỗng", () => {
    installMemoryStorage({
      [RESEARCH_ITEMS_STORAGE_KEY]: JSON.stringify({ id: "x" }),
    });
    expect(loadResearchItems()).toEqual([]);
  });

  it("loại mục sai hình dạng, chỉ giữ mục hợp lệ", () => {
    installMemoryStorage({
      [RESEARCH_ITEMS_STORAGE_KEY]: JSON.stringify([
        sampleItem,
        { id: "hong", title: 123 },
        "chuoi",
      ]),
    });
    expect(loadResearchItems()).toEqual([sampleItem]);
  });

  it("lưu rồi tải lại được nguyên vẹn (round-trip)", () => {
    const data = installMemoryStorage();
    saveResearchItems([sampleItem]);
    expect(data.get(RESEARCH_ITEMS_STORAGE_KEY)).toBe(
      JSON.stringify([sampleItem]),
    );
    expect(loadResearchItems()).toEqual([sampleItem]);
  });
});

describe("createResearchItem / updateResearchItem", () => {
  it("tạo item có đủ trường: id, title, type, content, createdAt, updatedAt", () => {
    const item = createResearchItem({
      title: "  Câu hỏi mới  ",
      type: "question",
      content: "Nội dung?",
    });
    expect(item.id).toBeTruthy();
    expect(item.title).toBe("Câu hỏi mới");
    expect(item.type).toBe("question");
    expect(item.content).toBe("Nội dung?");
    expect(item.createdAt).toBe(item.updatedAt);
    expect(new Date(item.createdAt).getTime()).not.toBeNaN();
  });

  it("cập nhật giữ nguyên id/createdAt và đổi updatedAt", () => {
    const updated = updateResearchItem(sampleItem, {
      title: "Tiêu đề mới",
      type: "note",
    });
    expect(updated.id).toBe(sampleItem.id);
    expect(updated.createdAt).toBe(sampleItem.createdAt);
    expect(updated.title).toBe("Tiêu đề mới");
    expect(updated.type).toBe("note");
    expect(updated.content).toBe(sampleItem.content);
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(sampleItem.updatedAt).getTime(),
    );
  });
});
