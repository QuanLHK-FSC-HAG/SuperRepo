/**
 * app/(workspace)/settings/page.tsx — Trang Cài đặt tài khoản.
 *
 * Client component dùng `useSession()` của next-auth v4:
 *  - Hiển thị thông tin phiên: tên, email, vai trò (ADMIN/USER), hạn phiên.
 *  - Nút đăng xuất (quay về /login).
 *  - Mục "Khóa API của tôi (BYOK)": CHỈ ghi chú + link sang trang Chat để
 *    nhập key. Key BYOK chỉ lưu trong phiên trình duyệt (sessionStorage),
 *    KHÔNG bao giờ gửi/lưu lên server — vì vậy trang này không có form
 *    nhập key.
 *
 * Route /settings đã được middleware bảo vệ (chưa đăng nhập thì về /login),
 * nên trạng thái "chưa có phiên" dưới đây chỉ là phòng thủ.
 */
"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

import { SignInButton } from "@/components/auth/sign-in-button";

export default function SettingsPage() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <p className="text-sm text-zinc-500">Đang tải thông tin tài khoản...</p>
      </main>
    );
  }

  if (!session?.user) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="text-xl font-bold">Cài đặt tài khoản</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Bạn chưa đăng nhập. Vui lòng đăng nhập để xem cài đặt tài khoản.
        </p>
        <div className="mt-4 max-w-xs">
          <SignInButton />
        </div>
      </main>
    );
  }

  const { user } = session;
  const isAdmin = user.role === "ADMIN";
  const hanPhien = session.expires
    ? new Date(session.expires).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "30 ngày kể từ lúc đăng nhập";

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
        Cài đặt tài khoản
      </h1>

      {/* Thông tin phiên đăng nhập */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Tài khoản của bạn
        </h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Tên hiển thị</dt>
            <dd className="font-medium text-zinc-900 dark:text-zinc-50">
              {user.name ?? "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Email</dt>
            <dd className="font-medium text-zinc-900 dark:text-zinc-50">
              {user.email}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Vai trò</dt>
            <dd className="font-medium text-zinc-900 dark:text-zinc-50">
              {isAdmin ? "Quản trị viên (ADMIN)" : "Người dùng (USER)"}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">Hạn phiên đăng nhập</dt>
            <dd className="font-medium text-zinc-900 dark:text-zinc-50">
              {hanPhien}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500">ID người dùng (cô lập dữ liệu)</dt>
            <dd className="break-all font-medium text-zinc-900 dark:text-zinc-50">
              {user.email}
            </dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          Dữ liệu của bạn được cô lập theo email đăng nhập: bạn chỉ thấy dữ
          liệu của chính mình.
        </p>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Đăng xuất
        </button>
      </section>

      {/* Khóa API của tôi (BYOK) — chỉ ghi chú + link, KHÔNG có form nhập key */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Khóa API của tôi (BYOK)
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
          Bạn có thể dùng khóa API của riêng mình (ví dụ Gemini, OpenRouter)
          để trò chuyện với AI. Khóa chỉ được lưu trong phiên trình duyệt của
          bạn và không bao giờ được gửi hay lưu lên máy chủ.
        </p>
        <Link
          href="/chat"
          className="mt-4 inline-block rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          Sang trang Chat để nhập khóa →
        </Link>
      </section>
    </main>
  );
}
