/**
 * middleware.ts — Bảo vệ route bằng NextAuth v4 (`withAuth`).
 *
 * Đã đối chiếu tài liệu chính thức next-auth.js.org (bản v4):
 *  - `withAuth` đọc JWT từ cookie phiên (ký bằng NEXTAUTH_SECRET).
 *  - `callbacks.authorized` trả về `false` thì người dùng bị chuyển về
 *    trang đăng nhập (`pages.signIn`).
 *  - Chỉ dùng API v4; KHÔNG dùng API v5.
 *
 * Phạm vi bảo vệ (matcher): dashboard `/`, toàn bộ module workspace và
 * toàn bộ `/api/*` — TRỪ `/api/auth/*` (endpoint của NextAuth, phải luôn
 * cho qua để luồng OAuth chạy được) và `/login` (không nằm trong matcher
 * nên mặc định đã mở).
 *
 * Lưu ý: với API route, khi chưa đăng nhập middleware sẽ chuyển hướng về
 * /login thay vì trả 401 (hành vi mặc định của middleware v4). Vì vậy các
 * API route vẫn phải tự kiểm tra phiên bằng `requireSession()` /
 * `getServerSession()` và trả 401/403 cho đúng chuẩn API.
 */
import { withAuth } from "next-auth/middleware";

export default withAuth({
  callbacks: {
    authorized: ({ req, token }) => {
      // Endpoint của NextAuth (đăng nhập / callback / session...): luôn cho qua.
      if (req.nextUrl.pathname.startsWith("/api/auth")) return true;
      // Các route còn lại trong matcher: chỉ cho qua khi có JWT hợp lệ.
      return !!token;
    },
  },
  pages: {
    signIn: "/login",
  },
});

export const config = {
  matcher: [
    "/", // Dashboard
    "/chat/:path*",
    "/documents/:path*",
    "/research/:path*",
    "/coding/:path*",
    "/memory/:path*",
    "/education/:path*",
    "/drive/:path*",
    "/projects/:path*",
    "/settings/:path*",
    "/api/:path*", // Toàn bộ API, trừ /api/auth/* (đã cho qua ở trên)
  ],
};
