/**
 * lib/ai/attachments.ts — Helper đính kèm file PHÍA TRÌNH DUYỆT.
 *
 * - File text nhỏ (.txt / .md / .json, tối đa 200KB) được đọc thành text ngay
 *   trong trình duyệt rồi đưa vào ngữ cảnh tin nhắn gửi đi.
 * - File khác (PDF / DOCX / ảnh...) chỉ xem trước tên + dung lượng — nội
 *   dung KHÔNG được trích xuất ở Giai đoạn 1 (trích xuất nội dung là
 *   Giai đoạn 3, module Documents). AI sẽ chỉ biết tên file, không đọc
 *   được nội dung file đó.
 *
 * File này không import gì phía server — chạy hoàn toàn trong trình duyệt.
 */

/** Dung lượng tối đa cho một file đính kèm đọc thành text. */
export const MAX_ATTACHMENT_BYTES = 200 * 1024;

/** Đuôi file được đọc thành text ở Giai đoạn 1. */
export const READABLE_EXTENSIONS = [".txt", ".md", ".json"] as const;

export type AttachmentKind = "text" | "preview-only";

export interface AttachmentContext {
  id: string;
  name: string;
  size: number;
  kind: AttachmentKind;
  /** Nội dung text — chỉ có khi `kind === "text"`. */
  text?: string;
  /** Ghi chú hiển thị cho file chưa trích xuất được nội dung. */
  note?: string;
}

/** Định dạng dung lượng file cho dễ đọc (vd: `12,4 KB`). */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isReadableFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return READABLE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/**
 * Đọc một file đính kèm thành ngữ cảnh để gửi kèm tin nhắn.
 *
 * @throws Error tiếng Việt khi file quá 200KB hoặc đọc lỗi.
 */
export async function readAttachment(file: File): Promise<AttachmentContext> {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error(
      `File "${file.name}" vượt quá 200KB (${formatFileSize(file.size)}). Giai đoạn 1 chỉ nhận file text nhỏ.`,
    );
  }

  if (!isReadableFile(file.name)) {
    return {
      id,
      name: file.name,
      size: file.size,
      kind: "preview-only",
      note: "Trích xuất nội dung PDF/DOCX/ảnh là Giai đoạn 3 — hiện chỉ gửi kèm tên và dung lượng file, AI chưa đọc được nội dung.",
    };
  }

  const text = await file.text();
  return { id, name: file.name, size: file.size, kind: "text", text };
}

/**
 * Ghép nội dung các file đính kèm thành một khối text để chèn vào đầu tin
 * nhắn gửi đi. File text → đưa cả nội dung; file khác → chỉ ghi tên file
 * kèm ghi chú "chưa trích xuất được nội dung".
 */
export function buildAttachmentContextBlock(
  attachments: AttachmentContext[],
): string {
  if (attachments.length === 0) return "";

  const parts = attachments.map((att) => {
    if (att.kind === "text") {
      return `[Nội dung file đính kèm: ${att.name}]\n\`\`\`\n${att.text ?? ""}\n\`\`\``;
    }
    return `[File đính kèm: ${att.name} (${formatFileSize(att.size)})] — chưa trích xuất được nội dung (Giai đoạn 3).`;
  });

  return parts.join("\n\n");
}
