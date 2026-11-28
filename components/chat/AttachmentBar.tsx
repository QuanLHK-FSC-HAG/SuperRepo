/**
 * components/chat/AttachmentBar.tsx — Thanh file đính kèm (hiển thị chip).
 *
 * Việc đọc file (theo `lib/ai/attachments.ts`) do page đảm nhiệm; component
 * này chỉ hiển thị danh sách file đã đính kèm + nút xóa từng file.
 */

"use client";

import { FileText, X } from "lucide-react";

import { formatFileSize, type AttachmentContext } from "@/lib/ai/attachments";

interface AttachmentBarProps {
  attachments: AttachmentContext[];
  onRemove: (id: string) => void;
}

export function AttachmentBar({ attachments, onRemove }: AttachmentBarProps) {
  if (attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {attachments.map((att) => (
        <span
          key={att.id}
          className="flex max-w-full items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs"
          title={att.note ?? att.name}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {att.name} ({formatFileSize(att.size)})
          </span>
          {att.kind === "text" ? (
            <span className="shrink-0 rounded-full bg-primary/10 px-1.5 text-primary">
              sẽ gửi nội dung
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-muted px-1.5 text-muted-foreground">
              chỉ gửi tên (GĐ3 mới đọc nội dung)
            </span>
          )}
          <button
            type="button"
            onClick={() => onRemove(att.id)}
            className="shrink-0 rounded-full p-0.5 hover:bg-accent"
            title={`Bỏ file ${att.name}`}
            aria-label={`Bỏ file ${att.name}`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      ))}
    </div>
  );
}
