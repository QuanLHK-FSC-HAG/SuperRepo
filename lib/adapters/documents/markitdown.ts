/**
 * lib/adapters/documents/markitdown.ts — Adapter TÙY CHỌN gọi worker
 * MarkItDown chạy NGOÀI repo.
 *
 * Bối cảnh: MarkItDown (chuyển nhiều định dạng file thành Markdown) là
 * thư viện Python — KHÔNG chạy được trên Vercel / trong repo Next.js này,
 * nên SuperRepo chỉ gọi tới một worker HTTP chạy ngoài qua biến môi trường
 * `MARKITDOWN_WORKER_URL`. Chưa cấu hình biến này thì adapter ở trạng thái
 * `not-configured` và UI hiển thị "chưa cấu hình" — KHÔNG giả lập kết quả.
 *
 * Hợp đồng với worker (do người triển khai worker tự thực hiện theo):
 * - POST `{MARKITDOWN_WORKER_URL}/convert`
 * - Body JSON: `{ "fileName": string, "contentBase64": string,
 *   "mimeType"?: string }` — `contentBase64` là nội dung file mã hóa base64.
 * - Trả JSON: `{ "markdown": string }` (HTTP 200).
 *
 * Trả `null` khi chưa cấu hình (phía gọi hiển thị "chưa cấu hình");
 * ném lỗi tiếng Việt khi worker đã cấu hình nhưng gọi thất bại.
 */

import type { AdapterConfig } from "@/lib/adapters/types";

export interface MarkItDownConvertInput {
  fileName: string;
  /** Nội dung file mã hóa base64. */
  contentBase64: string;
  mimeType?: string;
}

/** URL worker đã cấu hình hay chưa (chỉ đọc biến môi trường lúc gọi). */
export function getMarkItDownStatus(): AdapterConfig {
  const url = process.env.MARKITDOWN_WORKER_URL?.trim();
  if (!url) {
    return {
      status: "not-configured",
      reason:
        "Chưa cấu hình MARKITDOWN_WORKER_URL — worker MarkItDown chạy ngoài chưa được nối. Trích xuất file vẫn dùng trình duyệt (PDF/DOCX/XLSX).",
    };
  }
  return {
    status: "configured",
    reason: `Worker MarkItDown đã cấu hình (${url}).`,
  };
}

function getWorkerUrl(): string | null {
  return process.env.MARKITDOWN_WORKER_URL?.trim() || null;
}

/**
 * Gửi file tới worker MarkItDown ngoài để đổi thành Markdown.
 * Trả `null` khi chưa cấu hình worker.
 */
export async function convertWithMarkItDown(
  input: MarkItDownConvertInput,
): Promise<string | null> {
  const baseUrl = getWorkerUrl();
  if (!baseUrl) return null;

  const endpoint = `${baseUrl.replace(/\/+$/, "")}/convert`;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new Error(
      "Không kết nối được tới worker MarkItDown. Kiểm tra lại MARKITDOWN_WORKER_URL và trạng thái worker.",
    );
  }
  if (!res.ok) {
    throw new Error(
      `Worker MarkItDown báo lỗi HTTP ${res.status}. Kiểm tra lại worker và định dạng file gửi lên.`,
    );
  }
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error("Worker MarkItDown trả về dữ liệu không phải JSON.");
  }
  const markdown = (data as { markdown?: unknown } | null)?.markdown;
  if (typeof markdown !== "string" || !markdown.trim()) {
    throw new Error(
      "Worker MarkItDown không trả về nội dung Markdown. Kiểm tra lại worker.",
    );
  }
  return markdown;
}
