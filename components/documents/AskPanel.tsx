/**
 * components/documents/AskPanel.tsx — Hỏi đáp + tóm tắt trên một tài liệu.
 *
 * - Hỏi: POST /api/documents/ask { documentId, question } -> trả lời tiếng
 *   Việt kèm trích dẫn nguồn (chunk nào, tài liệu nào, điểm liên quan).
 * - Tóm tắt: POST /api/documents/summarize { documentId } -> bản tóm tắt
 *   + nút "Lưu lên Drive": client gọi API Drive của nhóm Drive
 *   (POST /api/drive/upload). Nếu Drive chưa kết nối (API chưa có hoặc
 *   trả lỗi) thì nút hiển thị "chưa kết nối Drive", không crash.
 */

"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type { DocumentItem } from "./DocumentList";

interface Citation {
  chunkIndex: number;
  documentId: string;
  documentTitle: string;
  excerpt: string;
  score: number;
}

interface AskPanelProps {
  document: DocumentItem;
  /** Drive đã kết nối hay chưa (page thăm dò GET /api/drive/status). */
  driveConnected: boolean;
}

function retrievalLabel(retrieval: string): string {
  switch (retrieval) {
    case "embedding":
      return "Tìm theo ngữ nghĩa (embedding)";
    case "keyword":
      return "Tìm theo từ khóa (chưa có embedding — kém chính xác hơn)";
    default:
      return "Không tìm được chunk liên quan";
  }
}

export function AskPanel({ document, driveConnected }: AskPanelProps) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [citations, setCitations] = useState<Citation[]>([]);
  const [retrieval, setRetrieval] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");

  const [summary, setSummary] = useState("");
  const [summaryMeta, setSummaryMeta] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  const [savingDrive, setSavingDrive] = useState(false);
  const [driveMessage, setDriveMessage] = useState("");

  async function handleAsk() {
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    setAskError("");
    try {
      const res = await fetch("/api/documents/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ documentId: document.id, question: q }),
      });
      const data = (await res.json()) as {
        answer?: string;
        citations?: Citation[];
        retrieval?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? `Lỗi HTTP ${res.status}.`);
      setAnswer(data.answer ?? "");
      setCitations(data.citations ?? []);
      setRetrieval(data.retrieval ?? "");
    } catch (err) {
      setAskError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi hỏi đáp.");
    } finally {
      setAsking(false);
    }
  }

  async function handleSummarize() {
    if (summarizing) return;
    setSummarizing(true);
    setSummaryError("");
    setDriveMessage("");
    try {
      const res = await fetch("/api/documents/summarize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ documentId: document.id }),
      });
      const data = (await res.json()) as {
        summary?: string;
        chunksUsed?: number;
        totalChunks?: number;
        truncated?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? `Lỗi HTTP ${res.status}.`);
      setSummary(data.summary ?? "");
      setSummaryMeta(
        `Tóm tắt từ ${data.chunksUsed ?? 0}/${data.totalChunks ?? 0} đoạn` +
          (data.truncated ? " (tài liệu dài nên chỉ tóm tắt phần đầu)" : ""),
      );
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi tóm tắt.");
    } finally {
      setSummarizing(false);
    }
  }

  async function handleSaveToDrive() {
    if (!summary || savingDrive) return;
    if (!driveConnected) {
      setDriveMessage("Chưa kết nối Drive — không thể lưu. Hãy kết nối Google Drive trước.");
      return;
    }
    setSavingDrive(true);
    setDriveMessage("");
    try {
      // API Drive do nhóm Drive cung cấp (POST /api/drive/upload).
      const res = await fetch("/api/drive/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: `Tom-tat-${document.title}.md`,
          content: `# Tóm tắt: ${document.title}\n\n${summary}\n`,
          mimeType: "text/markdown",
        }),
      });
      if (!res.ok) {
        // 503 = Drive chưa kết nối (route Drive trả thông báo tiếng Việt);
        // 404 = API chưa có; còn lại là lỗi chung.
        let message = `Lưu lên Drive thất bại (HTTP ${res.status}).`;
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // Body không phải JSON thì giữ thông báo mặc định.
        }
        if (res.status === 404) {
          message = "Chưa kết nối Drive — API Drive chưa khả dụng.";
        }
        throw new Error(message);
      }
      setDriveMessage("Đã lưu bản tóm tắt lên Drive.");
    } catch (err) {
      setDriveMessage(
        err instanceof Error
          ? err.message
          : "Chưa kết nối Drive — không thể lưu.",
      );
    } finally {
      setSavingDrive(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="truncate">{document.title}</CardTitle>
        <CardDescription>
          Hỏi đáp và tóm tắt dựa trên nội dung tài liệu này. Câu trả lời luôn
          kèm trích dẫn nguồn.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                void handleAsk();
              }
            }}
            placeholder="Hỏi về tài liệu này… (vd: Tài liệu này nói gì về…?)"
            rows={3}
            disabled={asking}
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void handleAsk()} disabled={asking || !question.trim()}>
              {asking && <Loader2 className="h-4 w-4 animate-spin" />}
              Hỏi
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleSummarize()}
              disabled={summarizing}
            >
              {summarizing && <Loader2 className="h-4 w-4 animate-spin" />}
              Tóm tắt tài liệu
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Mẹo: bấm Ctrl+Enter (hoặc Cmd+Enter) để gửi câu hỏi.
          </p>
        </div>

        {askError && (
          <p role="alert" className="text-sm text-destructive">
            {askError}
          </p>
        )}

        {answer && (
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-sm font-medium">Trả lời</p>
            <p className="whitespace-pre-wrap text-sm">{answer}</p>
            {retrieval && (
              <p className="text-xs text-muted-foreground">
                Cách tìm nguồn: {retrievalLabel(retrieval)}
              </p>
            )}
            {citations.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-sm font-medium">Nguồn trích dẫn</p>
                <ul className="space-y-2">
                  {citations.map((c) => (
                    <li key={c.chunkIndex} className="rounded-md bg-muted p-2 text-xs">
                      <p className="font-medium">
                        [chunk {c.chunkIndex}] {c.documentTitle}
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · điểm liên quan {c.score.toFixed(2)}
                        </span>
                      </p>
                      <p className="mt-1 text-muted-foreground">{c.excerpt}…</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {summaryError && (
          <p role="alert" className="text-sm text-destructive">
            {summaryError}
          </p>
        )}

        {summary && (
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-sm font-medium">Tóm tắt</p>
            <p className="whitespace-pre-wrap text-sm">{summary}</p>
            {summaryMeta && (
              <p className="text-xs text-muted-foreground">{summaryMeta}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSaveToDrive()}
                disabled={savingDrive || !driveConnected}
              >
                {savingDrive ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {driveConnected ? "Lưu lên Drive" : "Chưa kết nối Drive"}
              </Button>
              {!driveConnected && (
                <span className="text-xs text-muted-foreground">
                  Kết nối Google Drive để lưu kết quả.
                </span>
              )}
            </div>
            {driveMessage && (
              <p className="text-xs text-muted-foreground">{driveMessage}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
