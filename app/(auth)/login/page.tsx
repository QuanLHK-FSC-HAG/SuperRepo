/**
 * app/(auth)/login/page.tsx — Trang đăng nhập (tiếng Việt).
 *
 * Server component:
 *  - Đã đăng nhập rồi thì chuyển thẳng về dashboard `/`.
 *  - Lỗi OAuth (Google từ chối, cấu hình sai...) được NextAuth chuyển về
 *    đây kèm `?error=<mã>` (do `pages.error: "/login"` trong lib/auth.ts);
 *    trang dịch mã lỗi thành thông báo thân thiện.
 *  - Chỉ có đăng nhập bằng tài khoản Google, không có ô mật khẩu và hệ
 *    thống không lưu mật khẩu của người dùng.
 */
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/lib/auth";
import { SignInButton } from "@/components/auth/sign-in-button";

export const metadata = {
  title: "Đăng nhập — SuperRepo",
  description: "Đăng nhập SuperRepo bằng tài khoản Google.",
};

/** Dịch mã lỗi của NextAuth (?error=...) thành thông báo tiếng Việt dễ hiểu. */
function loiDangNhap(error: string | undefined): string | null {
  switch (error) {
    case "OAuthSignin":
    case "OAuthCallback":
    case "Callback":
      return "Đăng nhập Google thất bại. Vui lòng thử lại.";
    case "OAuthCreateAccount":
      return "Không tạo được tài khoản từ Google. Vui lòng thử lại sau.";
    case "OAuthAccountNotLinked":
      return "Tài khoản Google này đã liên kết với một phương thức đăng nhập khác.";
    case "AccessDenied":
      return "Bạn đã từ chối cấp quyền cho ứng dụng nên chưa đăng nhập được.";
    case "Configuration":
      return "Máy chủ chưa cấu hình đăng nhập Google. Vui lòng báo quản trị viên.";
    case "Verification":
      return "Liên kết xác minh đã hết hạn hoặc đã được sử dụng.";
    case "Default":
      return "Đã xảy ra lỗi khi đăng nhập. Vui lòng thử lại.";
    case undefined:
    case "":
      return null;
    default:
      return "Đã xảy ra lỗi khi đăng nhập. Vui lòng thử lại.";
  }
}

type LoginPageProps = {
  // Next.js 16: searchParams là Promise, phải await.
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  // Đã đăng nhập rồi thì không ở lại trang login.
  const session = await getServerSession(authOptions);
  if (session) redirect("/");

  const { error } = await searchParams;
  const thongBaoLoi = loiDangNhap(error);

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      <section className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          SuperRepo
        </h1>
        <p className="mt-2 text-center text-sm text-zinc-500 dark:text-zinc-400">
          Không gian làm việc AI tổng hợp — đăng nhập để tiếp tục
        </p>

        {thongBaoLoi && (
          <p
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {thongBaoLoi}
          </p>
        )}

        <div className="mt-6">
          <SignInButton />
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          Chỉ dùng tài khoản Google để đăng nhập — SuperRepo không yêu cầu
          và không lưu mật khẩu của bạn.
        </p>
      </section>
    </main>
  );
}
