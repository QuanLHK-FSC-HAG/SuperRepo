/**
 * lib/ai/tools.ts — Khung tool calling cho AI SDK v7.
 *
 * Cách đăng ký tool mới: thêm một mục vào `chatTools` theo đúng dạng
 * `tool({ description, inputSchema, execute })` của AI SDK v7
 * (`stopWhen: isStepCount(5)` ở route cho phép tối đa 5 vòng gọi tool).
 *
 * Quy tắc an toàn: tool ở đây CHỈ làm việc thuần túy (tính toán, đọc đồng
 * hồ). KHÔNG đọc/ghi file, KHÔNG gọi mạng, KHÔNG chạm dữ liệu người dùng.
 * Tool nào cần tác dụng phụ (ghi Drive, sửa dữ liệu...) phải có phê duyệt
 * riêng và cơ chế xác nhận của người dùng — không thêm tùy tiện.
 */

import { tool } from "ai";
import { z } from "zod";

/** Số vòng gọi tool tối đa trong một request chat. */
export const MAX_TOOL_STEPS = 5;

/**
 * Bộ tool của route chat. Route truyền nguyên bộ này vào `streamText`.
 * Thêm tool mới = thêm một key mới vào object này.
 */
export const chatTools = {
  /**
   * Tool mẫu an toàn: chỉ trả ngày giờ hiện tại, không chạm hệ thống.
   * Dùng để trả lời các câu hỏi kiểu "Bây giờ là mấy giờ?", "Hôm nay là
   * thứ mấy?".
   */
  getCurrentDateTime: tool({
    description:
      "Trả về ngày và giờ hiện tại. Chỉ đọc đồng hồ hệ thống, không chạm vào file, mạng hay dữ liệu người dùng.",
    inputSchema: z.object({
      timeZone: z
        .string()
        .optional()
        .describe(
          "Múi giờ IANA, ví dụ 'Asia/Ho_Chi_Minh'. Mặc định 'Asia/Ho_Chi_Minh'.",
        ),
    }),
    execute: async ({ timeZone }) => {
      const tz = timeZone?.trim() || "Asia/Ho_Chi_Minh";
      const now = new Date();
      return {
        dateTime: new Intl.DateTimeFormat("vi-VN", {
          dateStyle: "full",
          timeStyle: "medium",
          timeZone: tz,
        }).format(now),
        timeZone: tz,
        iso: now.toISOString(),
      };
    },
  }),
};

/** Kiểu của bộ tool chat (dùng để suy ra kiểu `UIMessage` ở route nếu cần). */
export type ChatTools = typeof chatTools;
