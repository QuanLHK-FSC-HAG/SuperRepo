/**
 * lib/education/types.ts — Kiểu dữ liệu chung cho workspace nghiên cứu đa năng.
 *
 * Module này BỎ HOÀN TOÀN cách nhìn giáo dục: không gắn môn học, không nội
 * dung chương trình, không soạn giáo án. Đây chỉ là các mục nghiên cứu tự do,
 * dùng được cho nghiên cứu khoa học AI bất kỳ (soạn tài liệu, tạo câu hỏi,
 * ma trận đề, ghi chú, nhiệm vụ...).
 *
 * File này chỉ chứa kiểu + hàm thuần túy (tạo/cập nhật item). Không chạm
 * localStorage, không gọi API — việc lưu trữ nằm ở lib/education/store.ts.
 */

export type ResearchItemType =
  | "document"
  | "question"
  | "matrix"
  | "note"
  | "task";

/** Tất cả các loại mục, theo thứ tự hiển thị trong giao diện. */
export const RESEARCH_ITEM_TYPES: ResearchItemType[] = [
  "document",
  "question",
  "matrix",
  "note",
  "task",
];

/** Nhãn tiếng Việt cho từng loại mục (loại chung, không gắn môn học nào). */
export const RESEARCH_ITEM_TYPE_LABELS: Record<ResearchItemType, string> = {
  document: "Tài liệu",
  question: "Câu hỏi",
  matrix: "Ma trận đề",
  note: "Ghi chú",
  task: "Nhiệm vụ",
};

export interface ResearchItem {
  id: string;
  title: string;
  type: ResearchItemType;
  /** Nội dung tự do (Markdown thô). */
  content: string;
  /** Thời điểm tạo/cập nhật, dạng chuỗi ISO 8601. */
  createdAt: string;
  updatedAt: string;
}

export interface NewResearchItemInput {
  title: string;
  type: ResearchItemType;
  content: string;
}

export type ResearchItemPatch = Partial<
  Pick<ResearchItem, "title" | "type" | "content">
>;

function newId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isResearchItemType(value: unknown): value is ResearchItemType {
  return (
    typeof value === "string" &&
    (RESEARCH_ITEM_TYPES as string[]).includes(value)
  );
}

/** Kiểm tra một giá trị thô có đúng hình dạng ResearchItem không. */
export function isResearchItem(value: unknown): value is ResearchItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.title === "string" &&
    isResearchItemType(v.type) &&
    typeof v.content === "string" &&
    typeof v.createdAt === "string" &&
    typeof v.updatedAt === "string"
  );
}

/** Tạo một mục nghiên cứu mới với id + mốc thời gian. */
export function createResearchItem(input: NewResearchItemInput): ResearchItem {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title: input.title.trim(),
    type: input.type,
    content: input.content,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Cập nhật một mục: chỉ đổi các trường trong patch, giữ nguyên id và
 * createdAt, đồng thời cập nhật updatedAt về thời điểm hiện tại.
 */
export function updateResearchItem(
  item: ResearchItem,
  patch: ResearchItemPatch,
): ResearchItem {
  return {
    ...item,
    title: patch.title !== undefined ? patch.title.trim() : item.title,
    type: patch.type !== undefined ? patch.type : item.type,
    content: patch.content !== undefined ? patch.content : item.content,
    updatedAt: new Date().toISOString(),
  };
}
