"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";

import type { AdapterConfig } from "@/lib/adapters/types";
import {
  RESEARCH_DEPTH_LABELS,
  type ResearchDepth,
  type ResearchTask,
} from "@/lib/adapters/research/gpt-researcher";
import { AdapterStatusBadge } from "@/components/adapter-status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TaskList } from "@/components/research/TaskList";
import { ReportView } from "@/components/research/ReportView";
import { vi } from "@/lib/i18n/vi";

const LOCAL_STORAGE_KEY = "superrepo:research-tasks";

function loadLocalTasks(): ResearchTask[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ResearchTask[]) : [];
  } catch {
    return [];
  }
}

export default function ResearchPage() {
  const [status, setStatus] = useState<AdapterConfig | null>(null);
  const [dbConfigured, setDbConfigured] = useState(true);
  const [note, setNote] = useState("");
  const [tasks, setTasks] = useState<ResearchTask[]>([]);
  const [selected, setSelected] = useState<ResearchTask | null>(null);
  const [topic, setTopic] = useState("");
  const [depth, setDepth] = useState<ResearchDepth>("medium");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  // Nạp danh sách tác vụ khi mở trang. Chưa có database thì tác vụ chỉ lưu
  // tạm trên trình duyệt này (localStorage) — xem ghi chú ở API route.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/research");
        const data = (await res.json()) as {
          status?: AdapterConfig;
          dbConfigured?: boolean;
          tasks?: ResearchTask[];
          note?: string;
        };
        if (cancelled) return;
         
        setStatus(data.status ?? null);
         
        setDbConfigured(data.dbConfigured ?? true);
         
        setNote(typeof data.note === "string" ? data.note : "");
        if (data.dbConfigured) {
           
          setTasks(Array.isArray(data.tasks) ? data.tasks : []);
        } else {
           
          setTasks(loadLocalTasks());
        }
      } catch {
        if (!cancelled) setError("Không tải được danh sách tác vụ nghiên cứu.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const configured = status?.status === "configured";

  function persistLocal(next: ResearchTask[]) {
    if (!dbConfigured) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // localStorage đầy hoặc bị chặn thì bỏ qua — tác vụ vẫn hiện trên màn hình.
      }
    }
  }

  function upsertTask(task: ResearchTask) {
    setTasks((prev) => {
      const next = [task, ...prev.filter((t) => t.id !== task.id)];
      persistLocal(next);
      return next;
    });
    setSelected(task);
  }

  async function startResearch() {
    if (!topic.trim() || running) return;
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.trim(), depth }),
      });
      const data = (await res.json()) as { task?: ResearchTask; error?: string };
      if (data.task) {
        upsertTask(data.task);
        if (res.ok) setTopic("");
      }
      if (!res.ok) {
        setError(
          typeof data.error === "string" && data.error
            ? data.error
            : "Nghiên cứu thất bại, thử lại sau.",
        );
      }
    } catch {
      setError("Không kết nối được tới máy chủ, thử lại sau.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Search className="h-6 w-6" />
        <h1 className="text-2xl font-bold tracking-tight">{vi.modules.research.name}</h1>
        {status && <AdapterStatusBadge status={status.status} />}
      </div>

      {!configured && status && (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Chưa cấu hình worker nghiên cứu</p>
            <p className="mt-1">{status.reason}</p>
            <p className="mt-1">
              GPT Researcher chạy Python + FastAPI ngoài Vercel. Triển khai worker riêng
              (repo gpt-researcher) rồi cấu hình biến môi trường{" "}
              <code className="rounded bg-muted px-1">GPT_RESEARCHER_API_URL</code> trỏ tới
              URL của worker.
            </p>
          </CardContent>
        </Card>
      )}

      {!dbConfigured && (
        <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          {note ||
            "Database chưa cấu hình nên tác vụ nghiên cứu chỉ lưu tạm trên trình duyệt này."}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Tác vụ nghiên cứu mới</CardTitle>
          <CardDescription>{vi.modules.research.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="research-topic">Chủ đề</Label>
            <Input
              id="research-topic"
              value={topic}
              placeholder="Ví dụ: Ứng dụng AI trong dạy học Tin học ở THPT"
              disabled={!configured || running}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") startResearch();
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="research-depth">Độ sâu</Label>
            <select
              id="research-depth"
              value={depth}
              disabled={!configured || running}
              onChange={(e) => setDepth(e.target.value as ResearchDepth)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {(Object.keys(RESEARCH_DEPTH_LABELS) as ResearchDepth[]).map((d) => (
                <option key={d} value={d}>
                  {RESEARCH_DEPTH_LABELS[d]}
                  {d === "short"
                    ? " — báo cáo ngắn, nhanh"
                    : d === "medium"
                      ? " — báo cáo chi tiết"
                      : " — nghiên cứu sâu, lâu nhất"}
                </option>
              ))}
            </select>
          </div>
          <Button onClick={startResearch} disabled={!configured || running || !topic.trim()}>
            {running ? "Đang nghiên cứu…" : "Bắt đầu nghiên cứu"}
          </Button>
          {running && (
            <p className="text-sm text-muted-foreground">
              Worker đang nghiên cứu… Quá trình này có thể mất vài phút, vui lòng chờ.
            </p>
          )}
          {error && (
            <p className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      <TaskList tasks={tasks} selectedId={selected?.id ?? null} onSelect={setSelected} />
      {selected && <ReportView task={selected} />}
    </div>
  );
}
