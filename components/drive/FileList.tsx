/**
 * components/drive/FileList.tsx — Danh sách file Google Drive.
 *
 * Hiện tên, loại file, ngày sửa, dung lượng. Bấm một file để xem nội dung.
 * Không tự gọi API — dữ liệu do trang cha truyền vào (đã lấy qua /api/drive).
 */
"use client";

import { FileText, Folder, Loader2 } from "lucide-react";

import type { DriveFile } from "@/lib/drive/client";
import { cn } from "@/lib/utils";

/** Nhãn tiếng Việt cho các loại file thường gặp. */
export function mimeTypeLabel(mimeType: string): string {
  if (mimeType === "application/vnd.google-apps.folder") return "Thư mục";
  if (mimeType === "application/vnd.google-apps.document") return "Google Docs";
  if (mimeType === "application/vnd.google-apps.spreadsheet") return "Google Sheets";
  if (mimeType === "application/vnd.google-apps.presentation") return "Google Slides";
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType === "text/plain") return "Text";
  if (mimeType === "text/markdown") return "Markdown";
  if (mimeType === "text/csv") return "CSV";
  if (mimeType.startsWith("image/")) return "Ảnh";
  if (mimeType.startsWith("video/")) return "Video";
  if (mimeType.startsWith("audio/")) return "Âm thanh";
  return mimeType;
}

function formatSize(size?: string): string {
  if (!size) return "";
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(modifiedTime?: string): string {
  if (!modifiedTime) return "—";
  const date = new Date(modifiedTime);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type FileListProps = {
  files: DriveFile[];
  /** Id file đang được chọn để xem nội dung. */
  selectedId?: string | null;
  loading?: boolean;
  onSelect: (file: DriveFile) => void;
};

export function FileList({ files, selectedId, loading, onSelect }: FileListProps) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Đang tải danh sách file…
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Chưa có file nào. Thử tải file text mới lên hoặc chọn file bằng Google Picker.
      </p>
    );
  }

  return (
    <ul className="divide-y">
      {files.map((file) => {
        const isFolder = file.mimeType === "application/vnd.google-apps.folder";
        const selected = selectedId === file.id;
        return (
          <li key={file.id}>
            <button
              type="button"
              onClick={() => onSelect(file)}
              disabled={isFolder}
              title={isFolder ? "Chưa hỗ trợ mở thư mục" : `Xem nội dung: ${file.name}`}
              className={cn(
                "flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors",
                "hover:bg-accent hover:text-accent-foreground",
                "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent",
                selected && "bg-accent",
              )}
            >
              {isFolder ? (
                <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{file.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {mimeTypeLabel(file.mimeType)}
                  {formatSize(file.size) ? ` · ${formatSize(file.size)}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatDate(file.modifiedTime)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
