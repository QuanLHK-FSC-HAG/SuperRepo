/**
 * components/coding/VibeProjects.tsx — Quản lý dự án Vibe Coding.
 *
 * - Có DB (Google Sheets, `initialProjects` khác null): tạo/xem project qua
 *   server action (lưu vào Sheets, dùng chung mọi thiết bị).
 * - Chưa có DB (`initialProjects` là null): lưu TẠM phía client trong
 *   localStorage, ghi rõ là bản tạm chỉ có trên trình duyệt này.
 */
"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProjectRecord } from "./types";

const LOCAL_KEY = "superrepo-vibe-projects";

export type CreateProjectResult =
  | { ok: true; project: ProjectRecord }
  | { ok: false; error: string };

export function VibeProjects({
  initialProjects,
  onCreate,
}: {
  /** `null` = DB chưa cấu hình → chế độ lưu tạm phía client. */
  initialProjects: ProjectRecord[] | null;
  /** Server action tạo project trong DB (chỉ dùng khi có DB). */
  onCreate: (name: string, description?: string) => Promise<CreateProjectResult>;
}) {
  const dbConfigured = initialProjects !== null;
  // Chế độ lưu tạm: nạp project từ localStorage ngay lúc khởi tạo state
  // (lazy initializer) thay vì setState trong effect — tránh lỗi lint
  // react-hooks/set-state-in-effect. Guard `window` vì component có thể
  // được render phía server lúc build.
  const [projects, setProjects] = useState<ProjectRecord[]>(() => {
    if (initialProjects !== null) return initialProjects;
    try {
      if (typeof window === "undefined") return [];
      const raw = localStorage.getItem(LOCAL_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as ProjectRecord[];
      }
    } catch {
      // localStorage hỏng thì bắt đầu danh sách trống.
    }
    return [];
  });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Chế độ lưu tạm: ghi project xuống localStorage mỗi khi danh sách đổi
  // (nạp lúc mở trang đã làm trong lazy initializer của useState ở trên).
  useEffect(() => {
    if (dbConfigured) return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(projects));
    } catch {
      // localStorage đầy/không dùng được thì thôi — danh sách vẫn hiện trong phiên.
    }
  }, [projects, dbConfigured]);

  async function createProject() {
    if (!name.trim()) {
      setError("Nhập tên dự án.");
      return;
    }
    setBusy(true);
    setError(null);
    if (!dbConfigured) {
      const project: ProjectRecord = {
        id: crypto.randomUUID(),
        userId: "local",
        name: name.trim(),
        description: description.trim() || undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) => [project, ...prev]);
      setName("");
      setDescription("");
      setBusy(false);
      return;
    }
    const result = await onCreate(name.trim(), description.trim() || undefined);
    if (!result.ok) {
      setError(result.error);
    } else {
      setProjects((prev) => [result.project, ...prev]);
      setName("");
      setDescription("");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      {!dbConfigured && (
        <p className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
          Database (Google Sheets) chưa cấu hình nên dự án chỉ lưu TẠM trên trình
          duyệt này (localStorage) — đổi máy hoặc xóa dữ liệu trình duyệt sẽ mất.
          Cấu hình database theo <code>docs/database-sheets.md</code> để lưu chung.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="vibe-name">Tên dự án</Label>
          <Input
            id="vibe-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="vd: Web ôn tập Tin học"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vibe-desc">Mô tả (tùy chọn)</Label>
          <Input
            id="vibe-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả ngắn về dự án"
            onKeyDown={(e) => {
              if (e.key === "Enter") void createProject();
            }}
          />
        </div>
        <Button onClick={() => void createProject()} disabled={busy}>
          Tạo dự án
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {projects.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có dự án Vibe Coding nào.</p>
      ) : (
        <ul className="space-y-2">
          {projects.map((project) => (
            <li key={project.id} className="rounded-md border p-3">
              <p className="text-sm font-medium">{project.name}</p>
              {project.description && (
                <p className="text-sm text-muted-foreground">{project.description}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Tạo lúc{" "}
                {new Date(project.createdAt).toLocaleString("vi-VN")}
                {!dbConfigured && " · lưu tạm trên trình duyệt này"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
