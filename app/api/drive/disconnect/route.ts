/**
 * POST /api/drive/disconnect — Ngắt kết nối Google Drive.
 *
 * Thu hồi access token OAuth của Google qua endpoint revoke
 * (https://oauth2.googleapis.com/revoke). Sau khi thu hồi, token trong
 * JWT không còn dùng được nữa.
 *
 * LƯU Ý: access token nằm trong JWT của phiên đăng nhập (xem `lib/auth.ts`)
 * nên sau khi thu hồi, người dùng cần ĐĂNG XUẤT rồi ĐĂNG NHẬP LẠI bằng
 * Google để kết nối lại Drive (lúc đó JWT mới sẽ chứa access token mới).
 */
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { getToken } from "next-auth/jwt";

import { authOptions } from "@/lib/auth";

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

  const token = await getToken({ req });
  const accessToken = token?.accessToken;
  if (typeof accessToken !== "string" || !accessToken) {
    return Response.json({
      disconnected: false,
      message: "Drive chưa được kết nối nên không có gì để ngắt.",
    });
  }

  // Thu hồi token tại Google. Google trả 200 khi thu hồi thành công và
  // 400 khi token đã hết hạn/không hợp lệ (coi như đã ngắt).
  let revoked = false;
  try {
    const res = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: accessToken }),
    });
    revoked = res.ok || res.status === 400;
  } catch {
    revoked = false;
  }

  if (!revoked) {
    return jsonError(
      "Không ngắt được kết nối Drive lúc này. Thử lại sau ít phút.",
      "REVOKE_FAILED",
      502,
    );
  }

  return Response.json({
    disconnected: true,
    message:
      "Đã ngắt kết nối Google Drive. Để kết nối lại, hãy đăng xuất rồi đăng nhập lại bằng tài khoản Google.",
  });
}
