"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";

/**
 * Providers phía client cho toàn app (Giai đoạn 1).
 * - ThemeProvider (next-themes): Dark/Light mode, attribute="class".
 * - SessionProvider (next-auth v4): không truyền `session` prop — nó tự fetch
 *   /api/auth/session phía client. Route /api/auth/* do nhóm Auth triển khai sau;
 *   trước lúc đó phiên chỉ đơn giản là chưa đăng nhập.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        {children}
      </ThemeProvider>
    </SessionProvider>
  );
}
