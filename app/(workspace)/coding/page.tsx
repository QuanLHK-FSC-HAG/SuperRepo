/**
 * app/(workspace)/coding/page.tsx — Trang Lập trình (Giai đoạn 5).
 *
 * Server component: lấy phiên + danh sách dự án Vibe Coding từ database
 * (Google Sheets qua `getDb()`). Chưa có DB thì `initialProjects` là null
 * và client tự lưu tạm trong localStorage (ghi rõ trong UI).
 *
 * Tạo dự án mới dùng server action `createVibeProject` trong chính file này
 * (kiểm tra phiên + DB phía server, không chạm lib/db hay lib/auth).
 */
import { getServerSession } from "next-auth";
import { Code2 } from "lucide-react";

import { authOptions } from "@/lib/auth";
import { getDb, type ProjectRecord } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { CodingWorkspace } from "@/components/coding/CodingWorkspace";
import type { CreateProjectResult } from "@/components/coding/VibeProjects";
import { vi } from "@/lib/i18n/vi";

async function createVibeProject(
  name: string,
  description?: string,
): Promise<CreateProjectResult> {
  "use server";
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) {
    return { ok: false, error: "Bạn chưa đăng nhập." };
  }
  const db = getDb();
  if (!db) {
    return {
      ok: false,
      error: "Database chưa cấu hình nên không lưu được dự án vào Sheets.",
    };
  }
  try {
    const project = await db.createProject(email, { name, description });
    return { ok: true, project };
  } catch (error) {
    console.error("[coding] Lỗi tạo project:", error);
    return {
      ok: false,
      error: "Không tạo được dự án. Thử lại sau ít phút.",
    };
  }
}

export default async function CodingPage() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  const db = getDb();
  let initialProjects: ProjectRecord[] | null = null;
  if (db && email) {
    try {
      initialProjects = await db.listProjects(email);
    } catch {
      // DB lỗi thì coi như chưa cấu hình — client chuyển sang lưu tạm.
      initialProjects = null;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Code2 className="h-6 w-6" />
        <h1 className="text-2xl font-bold tracking-tight">{vi.modules.coding.name}</h1>
        <Badge variant="secondary">GitHub chỉ đọc</Badge>
        <Badge variant="destructive">{vi.status.unsupportedOnVercel}</Badge>
      </div>
      <CodingWorkspace
        initialProjects={initialProjects}
        onCreateProject={createVibeProject}
      />
    </div>
  );
}
