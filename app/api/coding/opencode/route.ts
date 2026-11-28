/**
 * app/api/coding/opencode/route.ts — Proxy tối thiểu tới OpenCode server ngoài.
 *
 * GET  /api/coding/opencode
 *   → trạng thái adapter + danh sách agent (kiểm tra server có phản hồi).
 *   Chưa cấu hình OPENCODE_SERVER_URL → 503 "chưa cấu hình OpenCode server".
 *
 * POST /api/coding/opencode
 *   { action: "list-sessions" }
 *   { action: "create-session", title?, directory? }
 *   { action: "prompt", sessionId, prompt, agent?: "build" | "plan" }
 *
 * - Kiểm tra phiên bằng `getServerSession(authOptions)` trước mọi action.
 * - KHÔNG chạy agent trên Vercel: route chỉ chuyển tiếp request tới server
 *   OpenCode ngoài qua adapter `lib/adapters/coding/opencode.ts`.
 * - Prompt gửi đi sẽ chạy code/thao tác file TRÊN SERVER OPENCODE NGOÀI —
 *   chỉ dùng khi server đó là máy/sandbox của chính người dùng.
 */

import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import {
  checkOpencodeHealth,
  createOpencodeSession,
  getOpencodeConfig,
  listOpencodeSessions,
  OpencodeError,
  promptOpencodeSession,
} from "@/lib/adapters/coding/opencode";

export const maxDuration = 60;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

function mapOpencodeError(error: unknown): Response {
  if (error instanceof OpencodeError) {
    return jsonError(error.message, error.code, error.status);
  }
  console.error("[coding/opencode] Lỗi không rõ:", error);
  return jsonError(
    "Đã xảy ra lỗi khi nối tới OpenCode server.",
    "OPENCODE_ERROR",
    502,
  );
}

async function requireSession(): Promise<Response | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng OpenCode agent.",
      "UNAUTHORIZED",
      401,
    );
  }
  return null;
}

export async function GET(): Promise<Response> {
  const unauthorized = await requireSession();
  if (unauthorized) return unauthorized;

  const config = getOpencodeConfig();
  if (config.status === "not-configured") {
    return Response.json(
      {
        configured: false,
        status: config.status,
        reason: config.reason,
        agents: [],
      },
      { status: 503 },
    );
  }
  try {
    const health = await checkOpencodeHealth();
    return Response.json({
      configured: true,
      status: config.status,
      reason: config.reason,
      serverUrl: health.serverUrl,
      agents: health.agents,
    });
  } catch (error) {
    return mapOpencodeError(error);
  }
}

export async function POST(req: Request): Promise<Response> {
  const unauthorized = await requireSession();
  if (unauthorized) return unauthorized;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Body phải là object JSON.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError("Yêu cầu không hợp lệ (body JSON sai định dạng).", "BAD_REQUEST", 400);
  }

  const action = typeof body.action === "string" ? body.action : "";

  try {
    switch (action) {
      case "list-sessions": {
        const sessions = await listOpencodeSessions();
        return Response.json({ sessions });
      }
      case "create-session": {
        const title = typeof body.title === "string" ? body.title : "SuperRepo Coding";
        const directory = typeof body.directory === "string" && body.directory.trim()
          ? body.directory.trim()
          : undefined;
        const session = await createOpencodeSession(title, directory);
        return Response.json({ session });
      }
      case "prompt": {
        const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
        const prompt = typeof body.prompt === "string" ? body.prompt : "";
        const agent = body.agent === "plan" ? "plan" : "build";
        const result = await promptOpencodeSession(sessionId, prompt, agent);
        return Response.json({ result });
      }
      default:
        return jsonError(
          "Action không hợp lệ. Dùng một trong: list-sessions, create-session, prompt.",
          "BAD_REQUEST",
          400,
        );
    }
  } catch (error) {
    return mapOpencodeError(error);
  }
}
