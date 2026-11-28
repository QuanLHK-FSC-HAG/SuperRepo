/**
 * GET /api/drive/[id] — Đọc nội dung text của một file trên Google Drive.
 *
 * Luồng: kiểm tra phiên (getServerSession) → lấy DriveClient từ JWT →
 * getFile. File Google Docs/Sheets/Slides được export sang text/plain;
 * file text thường đọc trực tiếp. Chưa kết nối Drive → 503 tiếng Việt.
 */
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getDriveClient, getDriveErrorStatus, toDriveError } from "@/lib/drive/client";

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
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

  const { id } = await context.params;
  if (!id) {
    return jsonError("Thiếu id file.", "BAD_REQUEST", 400);
  }

  try {
    const file = await client.getFile(id);
    return Response.json({ file });
  } catch (error) {
    const mapped = toDriveError(error);
    return jsonError(mapped.message, "DRIVE_ERROR", getDriveErrorStatus(error));
  }
}
