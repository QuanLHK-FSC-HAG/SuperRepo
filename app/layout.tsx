import type { Metadata } from "next";

import "./globals.css";
import { Providers } from "@/components/providers";
import { vi } from "@/lib/i18n/vi";

export const metadata: Metadata = {
  title: vi.app.title,
  description: vi.app.description,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
