/**
 * components/drive/UploadForm.tsx — Form tạo file text mới trên Google Drive.
 *
 * Gửi { name, content, mimeType } lên `POST /api/drive/upload`. File tạo
 * xong trả về cho trang cha qua `onUploaded` để cập nhật danh sách.
 */
"use client";

import { useState } from "react";
import { Loader2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { DriveFile } from "@/lib/drive/client";

const MIME_OPTIONS = [
  { value: "text/plain", label: "Text (.txt)" },
  { value: "text/markdown", label: "Markdown (.md)" },
  { value: "text/csv", label: "CSV (.csv)" },
] as const;

type UploadFormProps = {
  onUploaded: (file: DriveFile) => void;
  disabled?: boolean;
};

export function UploadForm({ onUploaded, disabled }: UploadFormProps) {
  const [name, setName] = useState("");
  const [mimeType, setMimeType] = useState<string>("text/plain");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!name.trim()) {
      setError("Chưa nhập tên file.");
      return;
    }
    if (!content) {
      setError("Chưa nhập nội dung file.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/drive/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), content, mimeType }),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : "Không tải file lên được.";
        throw new Error(message);
      }
      const file = (data as { file: DriveFile }).file;
      onUploaded(file);
      setSuccess(`Đã tạo file "${file.name}" trên Drive.`);
      setName("");
      setContent("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải file lên được.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
        <div className="space-y-1.5">
          <Label htmlFor="drive-upload-name">Tên file</Label>
          <Input
            id="drive-upload-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: ghi-chu.txt"
            disabled={disabled || loading}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="drive-upload-type">Loại file</Label>
          <select
            id="drive-upload-type"
            value={mimeType}
            onChange={(e) => setMimeType(e.target.value)}
            disabled={disabled || loading}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {MIME_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="drive-upload-content">Nội dung</Label>
        <Textarea
          id="drive-upload-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Nhập nội dung text của file…"
          rows={6}
          disabled={disabled || loading}
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {success ? <p className="text-sm text-green-600 dark:text-green-400">{success}</p> : null}
      <Button type="submit" disabled={disabled || loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        Tải lên Drive
      </Button>
    </form>
  );
}
