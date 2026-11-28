/**
 * components/coding/OpencodePanel.tsx — Mục OpenCode agent.
 *
 * - Chưa cấu hình server → hiển thị "chưa cấu hình" + hướng dẫn chạy
 *   `opencode` ở máy người dùng / sandbox riêng, KHÔNG giả lập agent.
 * - Đã cấu hình → liệt kê agent, tạo session, gửi prompt (agent `build`
 *   toàn quyền hoặc `plan` chỉ đọc). Cảnh báo rõ: prompt sẽ chạy code
 *   trên server OpenCode ngoài, không chạy trên Vercel.
 */
"use client";

import { useEffect, useState } from "react";

import { AdapterStatusBadge } from "@/components/adapter-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AdapterStatus } from "@/lib/adapters/types";

interface AgentInfo {
  name: string;
  description?: string;
  mode: string;
  builtIn: boolean;
}

interface SessionInfo {
  id: string;
  title: string;
  directory: string;
}

export function OpencodePanel() {
  const [status, setStatus] = useState<AdapterStatus | null>(null);
  const [reason, setReason] = useState("");
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [title, setTitle] = useState("SuperRepo Coding");
  const [prompt, setPrompt] = useState("");
  const [agent, setAgent] = useState<"build" | "plan">("plan");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadStatus() {
    // Không gọi setLoading(true)/setError(null) ở đây: hàm này được gọi
    // từ effect lúc mở panel (`loading` đã khởi tạo là true); nút
    // "Kiểm tra lại" tự đặt lại 2 state này trước khi gọi.
    try {
      const res = await fetch("/api/coding/opencode");
      const data: unknown = await res.json();
      const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
      if (typeof obj.reason === "string") setReason(obj.reason);
      if (obj.configured === true) {
        setStatus("configured");
        setAgents(Array.isArray(obj.agents) ? (obj.agents as AgentInfo[]) : []);
        await loadSessions();
      } else {
        setStatus("not-configured");
        setError(
          typeof obj.error === "string"
            ? obj.error
            : "Chưa cấu hình OpenCode server.",
        );
      }
    } catch (err) {
      setStatus("not-configured");
      setError(err instanceof Error ? err.message : "Không kiểm tra được OpenCode server.");
    } finally {
      setLoading(false);
    }
  }

  async function loadSessions() {
    try {
      const res = await fetch("/api/coding/opencode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list-sessions" }),
      });
      const data: unknown = await res.json();
      const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
      if (res.ok && Array.isArray(obj.sessions)) {
        setSessions(obj.sessions as SessionInfo[]);
      }
    } catch {
      // Liệt kê session lỗi thì bỏ qua — trạng thái chính vẫn hiện được.
    }
  }

  useEffect(() => {
    // Await loader trong async IIFE (xem ghi chú ở trang Documents):
    // rule react-hooks/set-state-in-effect báo lỗi nếu gọi trực tiếp.
    void (async () => {
      await loadStatus();
    })();
    // Chỉ kiểm tra trạng thái một lần khi mở mục này.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createSession() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/coding/opencode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create-session", title }),
      });
      const data: unknown = await res.json();
      const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
      if (!res.ok) throw new Error(typeof obj.error === "string" ? obj.error : "Không tạo được session.");
      const session = obj.session as SessionInfo | undefined;
      if (!session) throw new Error("Server không trả về session.");
      setSessionId(session.id);
      setSessions((prev) => [session, ...prev]);
      setMessage(`Đã tạo session "${session.title}" (${session.id}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được session.");
    } finally {
      setBusy(false);
    }
  }

  async function sendPrompt() {
    if (!sessionId.trim() || !prompt.trim()) {
      setError("Cần có session và nội dung yêu cầu trước khi gửi cho agent.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/coding/opencode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "prompt", sessionId, prompt, agent }),
      });
      const data: unknown = await res.json();
      const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
      if (!res.ok) throw new Error(typeof obj.error === "string" ? obj.error : "Agent báo lỗi.");
      setMessage(
        `Agent (${agent}) đã nhận yêu cầu. Kết quả chi tiết xem trong session OpenCode — phản hồi đầy đủ (gồm diff file) sẽ hiện ở đây trong bản hoàn thiện.`,
      );
      setPrompt("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không gửi được yêu cầu cho agent.");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !status) {
    return <p className="text-sm text-muted-foreground">Đang kiểm tra OpenCode server…</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <AdapterStatusBadge status={status} />
        {status === "configured" && agents.length > 0 && (
          <span className="text-sm text-muted-foreground">
            Agent: {agents.map((a) => a.name).join(", ")}
          </span>
        )}
      </div>

      {status === "not-configured" && (
        <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
          <p>{reason || "Chưa cấu hình OpenCode server."}</p>
          <p>
            Để dùng agent chạy code thật: chạy OpenCode server ở máy của bạn hoặc
            sandbox riêng (ví dụ: <code>opencode serve</code> hoặc{" "}
            <code>npx opencode-ai serve</code>), rồi cấu hình{" "}
            <code>OPENCODE_SERVER_URL</code> trên server (vd:{" "}
            <code>http://localhost:4096</code>). OpenCode cần tiến trình server +
            shell riêng nên không chạy được trên Vercel.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setLoading(true);
              setError(null);
              void loadStatus();
            }}
          >
            Kiểm tra lại
          </Button>
        </div>
      )}

      {error && status === "configured" && (
        <p className="text-sm text-destructive">{error}</p>
      )}
      {message && <p className="text-sm text-green-600 dark:text-green-400">{message}</p>}

      {status === "configured" && (
        <>
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            Lưu ý: yêu cầu gửi đi sẽ chạy code và thao tác file TRÊN SERVER OPENCODE
            NGOÀI (máy/sandbox của bạn), không chạy trên Vercel. Dùng agent{" "}
            <strong>plan</strong> (chỉ đọc) khi chỉ muốn lập kế hoạch, agent{" "}
            <strong>build</strong> khi muốn sửa code thật.
          </p>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="opencode-title">Tiêu đề session mới</Label>
              <Input
                id="opencode-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <Button onClick={() => void createSession()} disabled={busy}>
              Tạo session mới
            </Button>
          </div>
          {sessions.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="opencode-session">Session</Label>
              <select
                id="opencode-session"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
              >
                <option value="">— Chọn session —</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.id.slice(0, 8)})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="opencode-agent">Agent</Label>
            <select
              id="opencode-agent"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={agent}
              onChange={(e) => setAgent(e.target.value as "build" | "plan")}
            >
              <option value="plan">plan — chỉ đọc, chỉ lập kế hoạch</option>
              <option value="build">build — toàn quyền, sửa code thật</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="opencode-prompt">Yêu cầu gửi cho agent</Label>
            <Textarea
              id="opencode-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="vd: Thêm kiểm tra dữ liệu đầu vào cho hàm tính điểm trong src/score.ts"
              rows={3}
            />
          </div>
          <Button onClick={() => void sendPrompt()} disabled={busy || !sessionId}>
            Gửi cho agent
          </Button>
        </>
      )}
    </div>
  );
}
