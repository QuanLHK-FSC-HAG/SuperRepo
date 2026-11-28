/**
 * app/api/chat/route.ts — API chat streaming (AI SDK v7).
 *
 * Định hướng repo khung mẫu (template): route này KHÔNG yêu cầu bất kỳ key
 * hay biến môi trường nào để build. Mọi key chỉ đọc LÚC REQUEST (trong
 * `getModel`); khi chưa có key nào (cả env lẫn BYOK) thì trả lỗi 503
 * "chưa cấu hình" bằng tiếng Việt, KHÔNG crash, KHÔNG throw lúc build.
 * Database (Google Sheets) là tùy chọn: `getDb()` trả `null` thì bỏ qua
 * việc lưu lịch sử, chat vẫn chạy bình thường.
 *
 * Luồng POST:
 *  1. Xác thực phiên (401 nếu chưa đăng nhập).
 *  2. Kiểm tra model được phép — mặc định chỉ model miễn phí (400 nếu không).
 *  3. Tạo model theo provider; thiếu key → 503 "chưa cấu hình".
 *  4. Rate limit 30 tin/giờ khi dùng key chung (BYOK được miễn) → 429.
 *  5. Lưu lịch sử qua `getDb()` khi DB đã cấu hình (bỏ qua khi chưa có).
 *  6. Streaming bằng `streamText` + tool calling (tối đa 5 vòng tool).
 *
 * Key BYOK trong body (`byokKey`) CHỈ dùng cho request này — không log,
 * không lưu, không đưa vào lịch sử chat.
 */

import { after } from "next/server";
import { getServerSession } from "next-auth";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";

import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { DEFAULT_MODEL_ID, isModelAllowed } from "@/lib/ai/models";
import { getModel } from "@/lib/ai/providers";
import { checkRateLimit } from "@/lib/ai/limits";
import { chatTools, MAX_TOOL_STEPS } from "@/lib/ai/tools";

export const maxDuration = 30;

const VI_INSTRUCTIONS = `Bạn là trợ lý AI của SuperRepo — không gian làm việc AI tổng hợp.
Trả lời bằng tiếng Việt, ngắn gọn, đúng trọng tâm. Khi không chắc chắn thì nói rõ là chưa chắc chắn, không bịa thêm thông tin.
Nếu người dùng hỏi về ngày giờ hiện tại, hãy dùng tool getCurrentDateTime thay vì đoán.`;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

/**
 * Ánh xạ client chat id (do `useChat` gửi lên trong body `id`) sang id đoạn
 * chat đã tạo trong Sheets. Lưu trong bộ nhớ — MẤT khi restart (xem ghi chú
 * ở `lib/ai/limits.ts`): sau restart, đoạn chat cũ sẽ được lưu thành đoạn
 * mới, không mất nội dung chat đang chạy.
 */
const chatIdByClientId = new Map<string, string>();

function extractTextFromMessages(messages: UIMessage[]): string {
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  if (!lastUser) return "";
  return lastUser.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("\n")
    .trim();
}

function mapProviderError(error: unknown): Response {
  const message = error instanceof Error ? error.message : String(error);
  // Lỗi thiếu key đã được xử lý riêng trước khi tới đây; đây là lỗi lúc gọi provider.
  if (/429|quota|rate limit|too many requests/i.test(message)) {
    return jsonError(
      "Đã hết lượt miễn phí (nhà cung cấp báo hết quota). Thử lại sau hoặc nhập key của bạn (BYOK) để tiếp tục.",
      "RATE_LIMITED",
      429,
    );
  }
  if (/401|403|invalid.*key|unauthorized|incorrect api key/i.test(message)) {
    return jsonError(
      "Key không hợp lệ hoặc chưa cấu hình. Kiểm tra lại key BYOK của bạn hoặc key trên server.",
      "NO_API_KEY",
      503,
    );
  }
  console.error("[chat] Lỗi provider:", message);
  return jsonError(
    "Đã xảy ra lỗi khi gọi AI. Thử lại sau ít phút.",
    "PROVIDER_ERROR",
    500,
  );
}

export async function POST(req: Request): Promise<Response> {
  // 1. Xác thực — Auth.js v4, phiên JWT (không cần DB vẫn chạy).
  // LƯU Ý: `lib/auth.ts` (nhóm Auth) hiện chỉ export `authOptions`, không
  // re-export `getServerSession`, nên import hàm này từ `next-auth` theo đúng
  // API Auth.js v4. Nếu nhóm Auth thêm `export { getServerSession }` vào
  // `lib/auth.ts` thì có thể gộp import về một chỗ.
  const session = await getServerSession(authOptions);
  const userEmail = session?.user?.email;
  if (!session?.user || !userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng chat.",
      "UNAUTHORIZED",
      401,
    );
  }

  // 2. Đọc body — mọi trường ngoài danh sách dưới đây đều bị bỏ qua.
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Body phải là object JSON.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError(
      "Yêu cầu không hợp lệ (body JSON sai định dạng).",
      "BAD_REQUEST",
      400,
    );
  }

  const messages = body.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    return jsonError("Chưa có tin nhắn để trả lời.", "BAD_REQUEST", 400);
  }

  const modelId =
    typeof body.modelId === "string" && body.modelId.trim()
      ? body.modelId.trim()
      : DEFAULT_MODEL_ID;

  // Key BYOK: chỉ dùng cho request này, không log, không lưu.
  const byokKey =
    typeof body.byokKey === "string" && body.byokKey.trim()
      ? body.byokKey.trim()
      : undefined;

  const clientChatId =
    typeof body.id === "string" && body.id.trim()
      ? body.id.trim()
      : crypto.randomUUID();

  // 3. Kiểm tra model được phép (mặc định chỉ model miễn phí).
  if (!isModelAllowed(modelId)) {
    return jsonError(
      `Model "${modelId}" không được phép dùng. Chỉ dùng model miễn phí trong danh sách cấu hình (mặc định không fallback sang model trả phí).`,
      "MODEL_NOT_ALLOWED",
      400,
    );
  }

  // 4. Tạo model — thiếu key thì trả 503 "chưa cấu hình" (không crash).
  let resolved;
  try {
    resolved = getModel(modelId, byokKey);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/chưa cấu hình key/i.test(message)) {
      return jsonError(
        `${message} Chat chưa được cấu hình key — nhập key của bạn (BYOK) hoặc cấu hình key trên server khi triển khai.`,
        "NO_API_KEY",
        503,
      );
    }
    return jsonError(message, "MODEL_ERROR", 400);
  }

  // 5. Rate limit — chỉ tính lượt sau khi đã qua các bước kiểm tra trên.
  // BYOK được miễn (dùng quota của chính người dùng).
  const limit = checkRateLimit(userEmail, resolved.isByok);
  if (!limit.allowed) {
    return jsonError(
      "Bạn đã hết lượt miễn phí trong giờ này (30 tin nhắn/giờ khi dùng key chung). Thử lại sau hoặc nhập key của bạn (BYOK) để tiếp tục không giới hạn.",
      "RATE_LIMITED",
      429,
    );
  }

  // 6. Chuyển UIMessage → ModelMessage (async ở AI SDK v7).
  let modelMessages;
  try {
    modelMessages = await convertToModelMessages(messages as UIMessage[], {
      tools: chatTools,
    });
  } catch {
    return jsonError(
      "Tin nhắn gửi lên không hợp lệ, không chuyển được cho AI.",
      "BAD_REQUEST",
      400,
    );
  }

  // 7. Lưu lịch sử (best-effort): DB chưa cấu hình thì bỏ qua, không crash.
  const userText = extractTextFromMessages(messages as UIMessage[]);
  const db = getDb();
  let dbChatId: string | null = null;
  if (db && userText) {
    try {
      const cached = chatIdByClientId.get(clientChatId);
      if (cached) {
        dbChatId = cached;
      } else {
        const chat = await db.createChat(userEmail, {
          title: userText.slice(0, 80),
          model: modelId,
        });
        dbChatId = chat.id;
        chatIdByClientId.set(clientChatId, chat.id);
      }
      await db.addChatMessage(dbChatId, { role: "user", content: userText });
    } catch {
      // Lưu lịch sử lỗi thì bỏ qua — không chặn chat.
      dbChatId = null;
    }
  }

  // 8. Streaming — lỗi của provider trong lúc stream sẽ hiện qua `onError`
  // (log server, không lộ key) và client nhận phần lỗi trong stream.
  let result;
  try {
    result = streamText({
      model: resolved.model,
      instructions: VI_INSTRUCTIONS,
      messages: modelMessages,
      tools: chatTools,
      stopWhen: isStepCount(MAX_TOOL_STEPS),
      abortSignal: req.signal,
      onError({ error }) {
        console.error(
          "[chat] streamText onError:",
          error instanceof Error ? error.message : error,
        );
      },
    });
  } catch (error) {
    return mapProviderError(error);
  }

  // Lưu câu trả lời của AI sau khi stream xong (không chặn response).
  if (db && dbChatId) {
    after(async () => {
      try {
        const text = await result.text;
        if (text?.trim()) {
          await db.addChatMessage(dbChatId, {
            role: "assistant",
            content: text,
          });
        }
      } catch {
        // Bỏ qua lỗi lưu lịch sử.
      }
    });
  }

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
