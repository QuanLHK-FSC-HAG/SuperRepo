/**
 * app/api/memory/route.ts — API trí nhớ dài hạn (mem0).
 *
 * - GET: tìm kiếm ký ức theo `?q=...`. Không có `q` thì liệt kê ký ức
 *   gần đây của người dùng. Chỉ hoạt động khi adapter mem0 đã bật.
 * - POST: thêm một ký ức mới `{ content }` cho người dùng hiện tại.
 *
 * Chưa bật Memory (thiếu MEM0_API_KEY và chưa bật OSS) → 503 tiếng Việt
 * "Memory chưa bật", KHÔNG trả ký ức giả. Mọi route đều kiểm tra phiên
 * bằng `getServerSession(authOptions)`; ký ức luôn gắn với email đăng nhập.
 */

import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getMemoryAdapter } from "@/lib/adapters/memory/mem0";

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

function memoryNotEnabled(): Response {
  return jsonError(
    "Memory chưa bật. Bật bằng MEM0_API_KEY (Mem0 Platform) hoặc MEM0_OSS_ENABLED=true (Mem0 OSS tự host với LLM/embedding miễn phí).",
    "MEMORY_NOT_ENABLED",
    503,
  );
}

export async function GET(req: Request): Promise<Response> {
  const session = await getServerSession(authOptions);
  const userEmail = session?.user?.email;
  if (!session?.user || !userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng trí nhớ.",
      "UNAUTHORIZED",
      401,
    );
  }

  const adapter = getMemoryAdapter();
  if (adapter.mode === "off" || !adapter.searchMemories || !adapter.listMemories) {
    return memoryNotEnabled();
  }

  const query = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  try {
    const memories = query
      ? await adapter.searchMemories(userEmail, query, 10)
      : await adapter.listMemories(userEmail, 20);
    return Response.json({ status: adapter.config, mode: adapter.mode, memories });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[memory] Lỗi mem0:", message);
    return jsonError(
      "Đã xảy ra lỗi khi đọc trí nhớ. Thử lại sau ít phút.",
      "MEMORY_ERROR",
      502,
    );
  }
}

export async function POST(req: Request): Promise<Response> {
  const session = await getServerSession(authOptions);
  const userEmail = session?.user?.email;
  if (!session?.user || !userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng trí nhớ.",
      "UNAUTHORIZED",
      401,
    );
  }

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

  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content) {
    return jsonError("Nội dung ký ức không được để trống.", "BAD_REQUEST", 400);
  }
  if (content.length > 5000) {
    return jsonError("Nội dung ký ức tối đa 5000 ký tự.", "BAD_REQUEST", 400);
  }

  const adapter = getMemoryAdapter();
  if (adapter.mode === "off" || !adapter.addMemory) {
    return memoryNotEnabled();
  }

  try {
    const memories = await adapter.addMemory(userEmail, content);
    return Response.json({ status: adapter.config, mode: adapter.mode, memories });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[memory] Lỗi mem0:", message);
    return jsonError(
      "Đã xảy ra lỗi khi lưu ký ức. Thử lại sau ít phút.",
      "MEMORY_ERROR",
      502,
    );
  }
}
