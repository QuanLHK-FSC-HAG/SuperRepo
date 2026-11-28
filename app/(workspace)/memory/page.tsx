"use client";

import { useEffect, useState } from "react";
import { Database } from "lucide-react";

import type { AdapterConfig } from "@/lib/adapters/types";
import type { MemoryItem, MemoryMode } from "@/lib/adapters/memory/mem0";
import { AdapterStatusBadge } from "@/components/adapter-status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MemorySearch } from "@/components/memory/MemorySearch";
import { vi } from "@/lib/i18n/vi";

export default function MemoryPage() {
  const [status, setStatus] = useState<AdapterConfig | null>(null);
  const [mode, setMode] = useState<MemoryMode>("off");
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [content, setContent] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const enabled = mode !== "off";

  async function loadMemories(query?: string): Promise<void> {
    try {
      const url = query ? `/api/memory?q=${encodeURIComponent(query)}` : "/api/memory";
      const res = await fetch(url);
      const data = (await res.json()) as {
        status?: AdapterConfig;
        mode?: MemoryMode;
        memories?: MemoryItem[];
        error?: string;
      };
      setStatus(data.status ?? null);
      setMode(data.mode ?? "off");
      if (res.ok) {
        setMemories(Array.isArray(data.memories) ? data.memories : []);
        setError("");
      } else {
        setMemories([]);
        setError(
          typeof data.error === "string" && data.error
            ? data.error
            : "Không tải được ký ức.",
        );
      }
    } catch {
      setError("Không kết nối được tới máy chủ, thử lại sau.");
    }
  }

  // Nạp ký ức gần đây khi mở trang.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await loadMemories();
       
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
     
  }, []);

  async function search(query: string) {
    setSearching(true);
    await loadMemories(query || undefined);
    setSearching(false);
  }

  async function addMemory() {
    if (!content.trim() || adding) return;
    setAdding(true);
    setError("");
    try {
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: content.trim() }),
      });
      const data = (await res.json()) as {
        memories?: MemoryItem[];
        error?: string;
      };
      if (res.ok) {
        setContent("");
        await loadMemories();
      } else {
        setError(
          typeof data.error === "string" && data.error
            ? data.error
            : "Không lưu được ký ức, thử lại sau.",
        );
      }
    } catch {
      setError("Không kết nối được tới máy chủ, thử lại sau.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Database className="h-6 w-6" />
        <h1 className="text-2xl font-bold tracking-tight">{vi.modules.memory.name}</h1>
        {status && <AdapterStatusBadge status={status.status} />}
      </div>

      {!enabled && status && (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Memory chưa bật</p>
            <p className="mt-1">{status.reason}</p>
            <p className="mt-1">
              Cách bật: cấu hình <code className="rounded bg-muted px-1">MEM0_API_KEY</code>{" "}
              (Mem0 Platform) hoặc{" "}
              <code className="rounded bg-muted px-1">MEM0_OSS_ENABLED=true</code> kèm key
              Gemini free / Ollama local (Mem0 OSS tự host). LLM và embedding mặc định
              của mem0 là OpenAI trả phí nên mẫu này luôn cấu hình lại sang provider
              miễn phí.
            </p>
          </CardContent>
        </Card>
      )}

      {enabled && (
        <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          Memory đang chạy qua {mode === "platform" ? "Mem0 Platform" : "Mem0 OSS tự host"}.
          Ký ức được lưu theo tài khoản Google của bạn.
        </p>
      )}

      {error && (
        <p className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {loading ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Đang tải ký ức…
          </CardContent>
        </Card>
      ) : (
        <MemorySearch
          results={memories}
          loading={searching}
          disabled={!enabled}
          onSearch={search}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thêm ký ức mới</CardTitle>
          <CardDescription>
            Ký ức giúp AI nhớ ngữ cảnh dài hạn của bạn: sở thích, dự án, thói quen làm
            việc…
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="memory-content">Nội dung ký ức</Label>
            <Textarea
              id="memory-content"
              rows={3}
              value={content}
              placeholder="Ví dụ: Tôi đang làm đề tài nghiên cứu về AI trong giáo dục, thích ví dụ thực tế hơn lý thuyết."
              disabled={!enabled || adding}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>
          <Button onClick={addMemory} disabled={!enabled || adding || !content.trim()}>
            {adding ? "Đang lưu…" : "Lưu ký ức"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
