import Link from "next/link";
import {
  BookOpen,
  Code2,
  Database,
  FileText,
  FolderKanban,
  GraduationCap,
  HardDrive,
  LayoutDashboard,
  MessageSquare,
  Search,
  Settings,
} from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/auth/user-menu";
import { vi } from "@/lib/i18n/vi";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: vi.nav.dashboard, icon: LayoutDashboard },
  { href: "/chat", label: vi.nav.chat, icon: MessageSquare },
  { href: "/documents", label: vi.nav.documents, icon: FileText },
  { href: "/research", label: vi.nav.research, icon: Search },
  { href: "/coding", label: vi.nav.coding, icon: Code2 },
  { href: "/memory", label: vi.nav.memory, icon: Database },
  { href: "/education", label: vi.nav.education, icon: GraduationCap },
  { href: "/drive", label: vi.nav.drive, icon: HardDrive },
  { href: "/projects", label: vi.nav.projects, icon: FolderKanban },
  { href: "/settings", label: vi.nav.settings, icon: Settings },
] as const;

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex h-16 items-center gap-2 border-b px-6">
          <BookOpen className="h-5 w-5" />
          <span className="text-lg font-semibold">{vi.app.name}</span>
        </div>
        <nav className="flex-1 space-y-1 p-4">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium",
                "text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t p-4 text-xs text-muted-foreground">
          Giai đoạn 1 — Khung nền
        </div>
      </aside>

      {/* Nội dung chính */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b bg-card px-4 md:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <BookOpen className="h-5 w-5" />
            <span className="text-lg font-semibold">{vi.app.name}</span>
          </div>
          <div className="hidden text-sm text-muted-foreground md:block">{vi.app.title}</div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
