/**
 * lib/education/store.ts — Lưu/tải danh sách mục nghiên cứu vào localStorage.
 *
 * Giai đoạn 6: dữ liệu CHỈ lưu tạm phía trình duyệt (key
 * "superrepo:research-items"), chưa nối server, chưa đồng bộ. Mọi hàm ở đây
 * đều chịu lỗi storage (trình duyệt chặn, dữ liệu hỏng) bằng cách bỏ qua
 * và trả về mảng rỗng — không bao giờ ném lỗi ra ngoài.
 */

import {
  isResearchItem,
  RESEARCH_ITEM_TYPE_LABELS,
  type ResearchItem,
} from "./types";

export const RESEARCH_ITEMS_STORAGE_KEY = "superrepo:research-items";

function getStorage(): Storage | null {
  try {
    if (typeof globalThis === "undefined") return null;
    const storage = (globalThis as { localStorage?: Storage }).localStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

/**
 * Tải danh sách mục đã lưu. Dữ liệu hỏng (JSON lỗi, không phải mảng, mục
 * sai hình dạng) thì bỏ qua phần hỏng đó: mục sai hình dạng bị loại,
 * toàn bộ dữ liệu không đọc được thì trả về mảng rỗng.
 */
export function loadResearchItems(): ResearchItem[] {
  const storage = getStorage();
  if (!storage) return [];
  let raw: string | null;
  try {
    raw = storage.getItem(RESEARCH_ITEMS_STORAGE_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isResearchItem);
  } catch {
    return [];
  }
}

/** Lưu toàn bộ danh sách mục. Lỗi storage (bị chặn, đầy) thì bỏ qua. */
export function saveResearchItems(items: ResearchItem[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(RESEARCH_ITEMS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Bỏ qua: dữ liệu vẫn còn trong bộ nhớ của trang cho tới khi tải lại.
  }
}

/** Xóa toàn bộ dữ liệu workspace nghiên cứu khỏi trình duyệt này. */
export function clearResearchItems(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(RESEARCH_ITEMS_STORAGE_KEY);
  } catch {
    // Bỏ qua.
  }
}

/**
 * Xuất một mục ra chuỗi Markdown để tải xuống phía trình duyệt.
 * Định dạng: tiêu đề H1, dòng meta (loại, ngày tạo, ngày cập nhật),
 * rồi toàn bộ nội dung tự do của mục.
 */
export function exportItemMarkdown(item: ResearchItem): string {
  const lines = [
    `# ${item.title || "Không có tiêu đề"}`,
    "",
    `- Loại: ${RESEARCH_ITEM_TYPE_LABELS[item.type]}`,
    `- Tạo lúc: ${item.createdAt}`,
    `- Cập nhật lúc: ${item.updatedAt}`,
    "",
    item.content,
    "",
  ];
  return lines.join("\n");
}
