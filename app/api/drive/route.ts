/**
 * GET /api/drive — Liệt kê file trên Google Drive của người dùng.
 *
 * Luồng: kiểm tra phiên (getServerSession) → lấy DriveClient từ JWT
 * (getDriveClient) → listFiles. Chưa kết nối Drive (không có access token
 * trong JWT) thì trả 503 tiếng Việt, không crash.
 *
 * Query param: `?q=<từ khoá>` — tìm file theo tên.
 */
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getDriveClient, getDriveErrorStatus, toDriveError } from "@/lib/drive/client";

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

export async function GET(req: NextRequest): Promise<Response> {
  // 1. Xác thực — Auth.js v4, phiên JWT (không cần DB vẫn chạy).
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng Drive.",
      "UNAUTHORIZED",
      401,
    );
  }

  // 2. Drive chưa kết nối (không có access token trong JWT) → 503.
  const client = await getDriveClient(req);
  if (!client) {
    return jsonError(
      "Drive chưa được kết nối. Hãy đăng nhập lại bằng tài khoản Google và đồng ý quyền truy cập Drive.",
      "DRIVE_NOT_CONNECTED",
      503,
    );
  }

  // 3. Liệt kê file (kèm tìm theo tên nếu có ?q=).
  try {
    const query = req.nextUrl.searchParams.get("q") ?? undefined;
    const files = await client.listFiles(query);
    return Response.json({ files });
  } catch (error) {
    const mapped = toDriveError(error);
    return jsonError(mapped.message, "DRIVE_ERROR", getDriveErrorStatus(error));
  }
}
