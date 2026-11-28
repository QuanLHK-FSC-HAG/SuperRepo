/**
 * GET /api/drive/token — Cấp access token + API key cho Google Picker phía client.
 *
 * Picker chạy hoàn toàn phía trình duyệt nên cần 2 thứ:
 *  - access token OAuth của Google (lấy từ JWT của phiên — KHÔNG hard-code,
 *    KHÔNG đưa token vào session client).
 *  - API key công khai `NEXT_PUBLIC_GOOGLE_API_KEY` (đọc phía server).
 *
 * Route này chỉ trả token cho chính người dùng đang đăng nhập (đã kiểm tra
 * phiên). Token chỉ sống ~1 giờ; hết hạn thì Picker sẽ báo lỗi và người
 * dùng cần tải lại trang / đăng nhập lại.
 */
import type { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { getToken } from "next-auth/jwt";

import { authOptions } from "@/lib/auth";

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

export async function GET(req: NextRequest): Promise<Response> {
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
    return jsonError(
      "Drive chưa được kết nối. Hãy đăng nhập lại bằng tài khoản Google và đồng ý quyền truy cập Drive.",
      "DRIVE_NOT_CONNECTED",
      503,
    );
  }

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY ?? "";
  if (!apiKey) {
    return jsonError(
      "Chưa cấu hình NEXT_PUBLIC_GOOGLE_API_KEY nên chưa mở được Google Picker.",
      "PICKER_NOT_CONFIGURED",
      503,
    );
  }

  return Response.json({ accessToken, apiKey });
}
