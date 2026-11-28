/**
 * lib/auth/roles.ts — Phân quyền ADMIN/USER + helper kiểm tra phiên (server).
 *
 * Quy tắc phân quyền (đã chốt):
 *  - ADMIN = email nằm trong biến môi trường ADMIN_EMAILS (phân cách dấu phẩy).
 *  - Mọi tài khoản Google còn lại đều là USER.
 *  - So sánh email không phân biệt hoa/thường, có cắt khoảng trắng thừa.
 *
 * Cô lập dữ liệu: userId của một người dùng chính là email của họ
 * (`session.user.email` / `session.user.id`); các module khác dùng email này
 * làm khóa để chỉ đọc/ghi dữ liệu của đúng người đó.
 */
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/lib/auth";

export type Role = "ADMIN" | "USER";

/** Đọc danh sách email quản trị từ ADMIN_EMAILS (chuẩn hóa về chữ thường). */
function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);
}

/**
 * Tính role từ email. Chưa đăng nhập (email rỗng/null) thì mặc định USER;
 * việc chặn truy cập do `requireSession()` / middleware lo.
 */
export function getRole(email: string | null | undefined): Role {
  if (!email) return "USER";
  return getAdminEmails().includes(email.trim().toLowerCase())
    ? "ADMIN"
    : "USER";
}

/** `true` khi phiên hiện tại thuộc về quản trị viên. */
export function isAdmin(session: Session | null | undefined): boolean {
  return session?.user?.role === "ADMIN";
}

/**
 * Helper dùng trong Server Component / Route Handler: lấy phiên hiện tại,
 * chưa đăng nhập thì chuyển về trang /login.
 */
export async function requireSession(): Promise<Session> {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  return session;
}

/**
 * Helper dùng trong Server Component / Route Handler của trang chỉ dành cho
 * quản trị viên: chưa đăng nhập thì về /login; đã đăng nhập nhưng không phải
 * ADMIN thì về trang chủ (dashboard).
 * Lưu ý: với API route, thay vì dùng hàm này, hãy tự kiểm tra session và
 * trả về 401 (chưa đăng nhập) / 403 (không đủ quyền) cho đúng chuẩn API.
 */
export async function requireAdmin(): Promise<Session> {
  const session = await requireSession();
  if (!isAdmin(session)) redirect("/");
  return session;
}
