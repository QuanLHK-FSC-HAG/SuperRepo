/**
 * lib/ai/limits.ts — Giới hạn dùng đơn giản cho key chung của server.
 *
 * - Tối đa 30 tin nhắn/giờ/người dùng khi dùng key chung của server.
 * - Người dùng BYOK (tự nhập key) được MIỄN giới hạn này (dùng quota của họ).
 * - Lưu trong bộ nhớ (Map) — MẤT khi restart server. Đây là giới hạn chống
 *   lạm dụng ở mức đơn giản cho Giai đoạn 1, KHÔNG phải hệ thống quota bền
 *   vững (muốn bền thì lưu vào database ở giai đoạn sau).
 *
 * `checkRateLimit` vừa kiểm tra vừa tính lượt dùng: chỉ gọi sau khi request
 * đã qua xác thực + kiểm tra model, để lượt gọi lỗi không bị tính oan.
 */

export const FREE_SHARED_LIMIT_PER_HOUR = 30;

const WINDOW_MS = 60 * 60 * 1000;

const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  /** Số lượt miễn phí còn lại trong giờ này (BYOK: không giới hạn). */
  remaining: number;
}

/**
 * Kiểm tra + ghi nhận 1 lượt dùng cho `userId`.
 *
 * @param userId - định danh người dùng (dùng email từ phiên đăng nhập).
 * @param isByok - `true` khi request dùng key BYOK → luôn cho qua.
 */
export function checkRateLimit(
  userId: string,
  isByok: boolean,
): RateLimitResult {
  if (isByok) {
    return { allowed: true, remaining: Number.POSITIVE_INFINITY };
  }

  const now = Date.now();
  const stamps = (buckets.get(userId) ?? []).filter(
    (t) => now - t < WINDOW_MS,
  );

  if (stamps.length >= FREE_SHARED_LIMIT_PER_HOUR) {
    buckets.set(userId, stamps);
    return { allowed: false, remaining: 0 };
  }

  stamps.push(now);
  buckets.set(userId, stamps);
  return {
    allowed: true,
    remaining: FREE_SHARED_LIMIT_PER_HOUR - stamps.length,
  };
}

/** Chỉ dùng cho test: xóa toàn bộ lượt đã ghi. */
export function __resetRateLimits(): void {
  buckets.clear();
}
