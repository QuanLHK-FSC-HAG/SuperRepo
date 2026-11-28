/**
 * components/documents/DocumentUploader.tsx — Kéo-thả / chọn file để tải lên.
 *
 * Luồng: chọn file (PDF/DOCX/XLSX, tối đa 20 MB) -> trích text HOÀN TOÀN
 * phía trình duyệt (`extractText`) -> POST /api/documents { title, source,
 * text } để lưu metadata + lập chỉ mục. File không bao giờ được gửi lên
 * server dưới dạng nhị phân.
 */

"use client";

import { useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { extractText, MAX_FILE_SIZE_LABEL } from "@/lib/documents/extract.client";
import type { DocumentItem } from "./DocumentList";

interface DocumentUploaderProps {
  onUploaded: (doc: DocumentItem) => void;
  /** Trạng thái adapter MarkItDown (để hiển thị "chưa cấu hình" khi cần). */
  markitdownConfigured: boolean;
  disabled?: boolean;
}

export function DocumentUploader({
  onUploaded,
  markitdownConfigured,
  disabled = false,
}: DocumentUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleFile(file: File | undefined | null) {
    if (!file || busy || disabled) return;
    setError("");
    setBusy(true);
    try {
      setStatus(`Đang trích xuất text từ "${file.name}" ngay trên trình duyệt…`);
      const extracted = await extractText(file);
      setStatus(
        `Đã trích ${extracted.text.length.toLocaleString("vi-VN")} ký tự` +
          (extracted.pages ? ` từ ${extracted.pages} trang` : "") +
          ". Đang lưu tài liệu…",
      );
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: file.name,
          source: file.name,
          text: extracted.text,
        }),
      });
      const data = (await res.json()) as {
        document?: DocumentItem;
        chunkCount?: number;
        embeddedCount?: number;
        embeddingNote?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? `Lỗi HTTP ${res.status} khi lưu tài liệu.`);
      }
      if (!data.document) {
        throw new Error("Server không trả về tài liệu đã lưu.");
      }
      setStatus(
        `Đã lưu "${data.document.title}" (${data.chunkCount ?? 0} đoạn` +
          (data.embeddedCount === 0
            ? ", chưa có embedding — hỏi đáp sẽ dùng tìm theo từ khóa"
            : `, đã nhúng ${data.embeddedCount ?? 0} đoạn`) +
          ").",
      );
      onUploaded(data.document);
    } catch (err) {
      setStatus("");
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi tải file lên.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tải tài liệu lên</CardTitle>
        <CardDescription>
          Hỗ trợ PDF, DOCX, XLSX — tối đa {MAX_FILE_SIZE_LABEL}. Text được trích
          xuất ngay trên trình duyệt của bạn, không gửi file gốc lên server.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div
          role="button"
          tabIndex={0}
          aria-label="Kéo-thả file vào đây hoặc bấm để chọn file"
          onClick={() => !busy && !disabled && inputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !busy && !disabled) {
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center text-sm transition-colors ${
            dragOver
              ? "border-primary bg-accent"
              : "border-input text-muted-foreground"
          } ${busy || disabled ? "opacity-60" : "cursor-pointer hover:border-primary"}`}
        >
          {busy ? (
            <Loader2 className="h-8 w-8 animate-spin" />
          ) : (
            <FileUp className="h-8 w-8" />
          )}
          <p>
            {busy
              ? "Đang xử lý…"
              : "Kéo-thả file vào đây hoặc bấm để chọn file"}
          </p>
          <p className="text-xs">PDF · DOCX · XLSX — tối đa {MAX_FILE_SIZE_LABEL}</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.xlsx"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy || disabled}
          onClick={() => inputRef.current?.click()}
        >
          Chọn file
        </Button>
        {status && <p className="text-sm text-muted-foreground">{status}</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Chuyển đổi bằng MarkItDown (worker ngoài):{" "}
          {markitdownConfigured ? "đã cấu hình" : "chưa cấu hình"}
        </p>
      </CardContent>
    </Card>
  );
}
