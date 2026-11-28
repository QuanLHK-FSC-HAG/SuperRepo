import Link from "next/link";
import {
  BookOpen,
  Code2,
  Database,
  FileText,
  FolderKanban,
  GraduationCap,
  HardDrive,
  MessageSquare,
  Search,
  Settings,
} from "lucide-react";

import { AdapterStatusBadge } from "@/components/adapter-status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AdapterConfig } from "@/lib/adapters/types";
import { vi } from "@/lib/i18n/vi";

type ModuleCard = {
  href: string;
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  adapter: AdapterConfig;
  phaseNote: string;
};

/**
 * Trạng thái từng module ở Giai đoạn 1 (chỉ khung nền + Dashboard).
 * - Chat / Documents / Memory / Drive / Projects / Settings: chưa cấu hình,
 *   nhóm phụ trách sẽ nối vào ở các giai đoạn sau.
 * - Research / Coding: chạy ngoài Vercel (Python / server riêng), dạng adapter tùy chọn.
 * - Education: bản tạm lưu trên trình duyệt, đang chờ định hướng.
 */
const modules: ModuleCard[] = [
  {
    href: "/",
    name: vi.modules.dashboard.name,
    description: vi.modules.dashboard.description,
    icon: BookOpen,
    adapter: { status: "configured", reason: "Khung nền + Dashboard đã xong ở Giai đoạn 1." },
    phaseNote: "Giai đoạn 1 — đã xong",
  },
  {
    href: "/chat",
    name: vi.modules.chat.name,
    description: vi.modules.chat.description,
    icon: MessageSquare,
    adapter: { status: "not-configured", reason: "Nhóm Chat sẽ triển khai ở giai đoạn sau." },
    phaseNote: "Giai đoạn sau",
  },
  {
    href: "/documents",
    name: vi.modules.documents.name,
    description: vi.modules.documents.description,
    icon: FileText,
    adapter: { status: "not-configured", reason: "Chưa nối Google Drive, chưa có worker chuyển đổi." },
    phaseNote: "Giai đoạn sau",
  },
  {
    href: "/research",
    name: vi.modules.research.name,
    description: vi.modules.research.description,
    icon: Search,
    adapter: {
      status: "unsupported-on-vercel",
      reason: "GPT Researcher chạy Python + FastAPI — gọi qua API worker ngoài.",
    },
    phaseNote: "Adapter tùy chọn",
  },
  {
    href: "/coding",
    name: vi.modules.coding.name,
    description: vi.modules.coding.description,
    icon: Code2,
    adapter: {
      status: "unsupported-on-vercel",
      reason: "OpenCode cần server + shell riêng — gọi qua OpenCode server ngoài.",
    },
    phaseNote: "Adapter tùy chọn",
  },
  {
    href: "/memory",
    name: vi.modules.memory.name,
    description: vi.modules.memory.description,
    icon: Database,
    adapter: { status: "not-configured", reason: "Chưa cấu hình Mem0 (adapter tùy chọn)." },
    phaseNote: "Giai đoạn sau",
  },
  {
    href: "/education",
    name: vi.modules.education.name,
    description: vi.modules.education.description,
    icon: GraduationCap,
    adapter: {
      status: "not-configured",
      reason: "Bản tạm lưu trên trình duyệt — đang chờ định hướng phạm vi.",
    },
    phaseNote: "Bản tạm",
  },
  {
    href: "/drive",
    name: vi.modules.drive.name,
    description: vi.modules.drive.description,
    icon: HardDrive,
    adapter: { status: "not-configured", reason: "Chưa nối Google Drive API." },
    phaseNote: "Giai đoạn sau",
  },
  {
    href: "/projects",
    name: vi.modules.projects.name,
    description: vi.modules.projects.description,
    icon: FolderKanban,
    adapter: { status: "not-configured", reason: "Chưa có dữ liệu — database Google Sheets chưa nối." },
    phaseNote: "Giai đoạn sau",
  },
  {
    href: "/settings",
    name: vi.modules.settings.name,
    description: vi.modules.settings.description,
    icon: Settings,
    adapter: { status: "not-configured", reason: "Nhóm Auth sẽ triển khai ở giai đoạn sau." },
    phaseNote: "Giai đoạn sau",
  },
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          {vi.app.greeting} 👋
        </h1>
        <p className="mt-1 text-muted-foreground">{vi.app.greetingSub}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map((m) => (
          <Link key={m.href} href={m.href} className="block">
            <Card className="h-full transition-colors hover:bg-accent/50">
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2">
                  <m.icon className="h-5 w-5 text-muted-foreground" />
                  <CardTitle className="text-base">{m.name}</CardTitle>
                </div>
                <AdapterStatusBadge status={m.adapter.status} />
              </CardHeader>
              <CardContent className="space-y-2">
                <CardDescription>{m.description}</CardDescription>
                <p className="text-xs text-muted-foreground">{m.adapter.reason}</p>
                <p className="text-xs font-medium">{m.phaseNote}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
