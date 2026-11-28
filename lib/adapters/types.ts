/**
 * Trạng thái cấu hình của một adapter (dịch vụ ngoài / module nặng).
 * - "configured": đã cấu hình, dùng được.
 * - "not-configured": chưa cấu hình (thiếu key, thiếu kết nối, hoặc đang chờ làm).
 * - "unsupported-on-vercel": không chạy được trên Vercel, phải tách thành
 *   adapter tùy chọn gọi tới worker/server chạy ngoài.
 */
export type AdapterStatus = "configured" | "not-configured" | "unsupported-on-vercel";

export interface AdapterConfig {
  status: AdapterStatus;
  /** Lý do / mô tả ngắn bằng tiếng Việt. */
  reason: string;
  /** Link tài liệu hướng dẫn cấu hình (nếu có). */
  docsUrl?: string;
}

/** Nhãn tiếng Việt cho từng trạng thái adapter. */
export function statusLabelVi(status: AdapterStatus): string {
  switch (status) {
    case "configured":
      return "Đã cấu hình";
    case "not-configured":
      return "Chưa cấu hình";
    case "unsupported-on-vercel":
      return "Không chạy trên Vercel";
  }
}
