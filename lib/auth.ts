/**
 * lib/auth.ts — Cấu hình Auth.js v4 (gói `next-auth` 4.24.15, STABLE).
 *
 * KHÔNG dùng Auth.js v5 (vẫn là beta): API v4 dưới đây đã được đối chiếu
 * với tài liệu chính thức next-auth.js.org (bản v4).
 *
 * Luồng hoạt động:
 *  - Người dùng đăng nhập bằng tài khoản Google (OAuth).
 *  - Phiên chạy bằng JWT (`session.strategy: "jwt"`) nên Auth KHÔNG cần
 *    database vẫn chạy được (database Google Sheets do nhóm khác làm).
 *  - Phân quyền ADMIN/USER dựa vào email nằm trong biến môi trường
 *    ADMIN_EMAILS (xem `lib/auth/roles.ts`).
 *  - `accessToken` / `refreshToken` của Google được giữ trong JWT để các
 *    giai đoạn sau dùng cho Google Drive / Google Sheets.
 *
 * Biến môi trường cần có (xem `.env.example`):
 *  - GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET: OAuth client của Google.
 *  - NEXTAUTH_SECRET: chuỗi bí mật ký JWT (`openssl rand -base64 32`).
 *  - NEXTAUTH_URL: URL gốc của app (ví dụ http://localhost:3000).
 *  - ADMIN_EMAILS: danh sách email quản trị, phân cách bằng dấu phẩy.
 */
import type { DefaultSession, NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";

import { getRole, type Role } from "@/lib/auth/roles";

/**
 * Mở rộng kiểu dữ liệu của next-auth v4 để TypeScript hiểu thêm 2 trường
 * tự thêm vào phiên: `id` (định danh người dùng = `sub` của JWT) và `role`.
 * Đây là cách mở rộng kiểu chính thức của next-auth v4 (module augmentation).
 */
declare module "next-auth" {
  interface Session {
    user: {
      /** Định danh người dùng trong JWT (Google `sub`). Dùng làm userId để cô lập dữ liệu. */
      id: string;
      /** Phân quyền: "ADMIN" nếu email nằm trong ADMIN_EMAILS, còn lại là "USER". */
      role: Role;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    /** Phân quyền, tính lại ở mỗi lần đăng nhập từ email trong token. */
    role?: Role;
    /**
     * Access token OAuth của Google (hạn ~1 giờ). CHỈ đọc được phía server
     * qua `getToken()` — không đưa vào `session.user` để tránh lộ ra client.
     */
    accessToken?: string;
    /**
     * Refresh token OAuth của Google (để xin access token mới khi hết hạn,
     * phục vụ Drive/Sheets ở giai đoạn sau). Google chỉ cấp khi đăng nhập
     * với `access_type: "offline"` + `prompt: "consent"` (xem dưới).
     */
    refreshToken?: string;
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      authorization: {
        params: {
          // Buộc Google hiện lại màn hình đồng ý để luôn trả về refresh_token.
          // Nếu không có 2 tham số này, Google chỉ cấp refresh_token ở lần
          // đăng nhập đầu tiên, các lần sau sẽ không có.
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
          // Scope Drive: GoogleProvider mặc định chỉ xin
          // "openid email profile" nên token không có quyền Drive và mọi
          // lệnh gọi Drive API sẽ trả 403. Thêm drive.file để Drive
          // (Giai đoạn 2) dùng được token này. Chỉ xin quyền trên file
          // do app tạo/mở, không xin quyền toàn bộ Drive.
          scope:
            "openid email profile https://www.googleapis.com/auth/drive.file",
        },
      },
    }),
  ],

  // Phiên JWT: không cần bảng session trong database; cookie phiên được
  // ký bằng NEXTAUTH_SECRET. Hạn mặc định 30 ngày, tự gia hạn khi dùng.
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 ngày (giây)
  },

  secret: process.env.NEXTAUTH_SECRET,

  // Trang đăng nhập tự làm; lỗi OAuth cũng quay về /login để hiện thông báo
  // thân thiện thay vì trang lỗi mặc định của NextAuth.
  pages: {
    signIn: "/login",
    error: "/login",
  },

  callbacks: {
    /**
     * Chạy mỗi khi tạo/cập nhật JWT.
     * - Lần đăng nhập đầu (`account` có giá trị): lưu token OAuth của Google
     *   vào JWT để dùng cho Drive/Sheets ở giai đoạn sau.
     * - Mọi lần: gắn `role` theo email (ADMIN nếu email trong ADMIN_EMAILS).
     */
    async jwt({ token, account }) {
      if (account) {
        token.accessToken = account.access_token;
        // refresh_token có thể undefined nếu Google không cấp (xem ghi chú ở trên).
        token.refreshToken = account.refresh_token;
      }
      token.role = getRole(token.email);
      return token;
    },

    /**
     * Chạy mỗi khi phía client/server đọc phiên (`useSession`,
     * `getServerSession`). Đưa `id` + `role` từ JWT vào `session.user`
     * để giao diện và API dùng được mà không cần giải mã JWT.
     * Lưu ý: accessToken KHÔNG đưa vào đây (chỉ dùng phía server).
     */
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role ?? getRole(session.user.email);
      }
      return session;
    },
  },
};
