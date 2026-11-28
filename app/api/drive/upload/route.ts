/**
 * POST /api/drive/upload — Tạo file text mới trên Google Drive.
 *
 * Body JSON: { name: string, content: string, mimeType?: string }
 * (mimeType mặc định "text/plain"). Chưa kết nối Drive → 503 tiếng Việt.
 */
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getDriveClient, getDriveErrorStatus, toDriveError } from "@/lib/drive/client";

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

export async function POST(req: NextRequest): Promise<Response> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng Drive.",
      "UNAUTHORIZED",
      401,
    );
  }

  const client = await getDriveClient(req);
  if (!client) {
    return jsonError(
      "Drive chưa được kết nối. Hãy đăng nhập lại bằng tài khoản Google và đồng ý quyền truy cập Drive.",
      "DRIVE_NOT_CONNECTED",
      503,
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
    return jsonError("Yêu cầu không hợp lệ (body JSON sai định dạng).", "BAD_REQUEST", 400);
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const content = typeof body.content === "string" ? body.content : "";
  const mimeType =
    typeof body.mimeType === "string" && body.mimeType.trim()
      ? body.mimeType.trim()
      : "text/plain";

  if (!name) {
    return jsonError("Chưa nhập tên file.", "BAD_REQUEST", 400);
  }
  if (!content) {
    return jsonError("Chưa nhập nội dung file.", "BAD_REQUEST", 400);
  }

  try {
    const file = await client.uploadText(name, content, mimeType);
    return Response.json({ file }, { status: 201 });
  } catch (error) {
    const mapped = toDriveError(error);
    return jsonError(mapped.message, "DRIVE_ERROR", getDriveErrorStatus(error));
  }
}
