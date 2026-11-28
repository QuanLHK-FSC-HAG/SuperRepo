/**
 * components/auth/user-menu.tsx — Menu người dùng ở header workspace.
 *
 * Client component dùng `useSession()` của next-auth v4. Hiển thị avatar /
 * tên / email + huy hiệu vai trò (ADMIN/USER), bấm vào thì mở menu có nút
 * đăng xuất (`signOut`, quay về /login).
 *
 * Yêu cầu tích hợp (nhóm Scaffold): `app/layout.tsx` phải bọc app bằng
 * `<SessionProvider>` thì `useSession()` mới có dữ liệu. Menu này được
 * chèn vào header trong `app/(workspace)/layout.tsx`.
 */
"use client";

import { useState } from "react";
import { signOut, useSession } from "next-auth/react";

import { SignInButton } from "@/components/auth/sign-in-button";

export function UserMenu() {
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);

  if (status === "loading") {
    return (
      <div className="h-9 w-9 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-700" />
    );
  }

  // Chưa đăng nhập (không nên xảy ra trong workspace vì middleware đã chặn,
  // nhưng vẫn xử lý cho an toàn): hiện nút đăng nhập.
  if (!session?.user) {
    return (
      <div className="w-56">
        <SignInButton label="Đăng nhập" />
      </div>
    );
  }

  const { user } = session;
  const isAdmin = user.role === "ADMIN";
  const initial = (user.name ?? user.email ?? "?").trim().charAt(0).toUpperCase();

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-zinc-200 bg-white py-1 pl-1 pr-3 text-sm shadow-sm transition hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
      >
        {user.image ? (
          // Ảnh đại diện từ tài khoản Google.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.image}
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500 text-sm font-semibold text-white">
            {initial}
          </span>
        )}
        <span className="max-w-32 truncate font-medium text-zinc-800 dark:text-zinc-100">
          {user.name ?? user.email}
        </span>
        <span
          className={
            isAdmin
              ? "rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
              : "rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
          }
        >
          {isAdmin ? "Quản trị" : "Người dùng"}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-zinc-200 bg-white p-4 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            {user.name}
          </p>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
            {user.email}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Vai trò:{" "}
            <strong>{isAdmin ? "Quản trị viên (ADMIN)" : "Người dùng (USER)"}</strong>
          </p>
          <hr className="my-3 border-zinc-200 dark:border-zinc-700" />
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="w-full rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}
