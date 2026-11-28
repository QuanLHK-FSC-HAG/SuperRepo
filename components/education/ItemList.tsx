"use client";

import { Trash2 } from "lucide-react";

import { ItemTypeBadge } from "./ItemTypeBadge";
import type { ResearchItem } from "@/lib/education/types";
import { cn } from "@/lib/utils";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("vi-VN");
}

interface ItemListProps {
  items: ResearchItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

export function ItemList({ items, selectedId, onSelect, onDelete }: ItemListProps) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        Chưa có mục nào. Bấm “Mục mới” để tạo mục nghiên cứu đầu tiên.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const selected = item.id === selectedId;
        return (
          <li key={item.id}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => onSelect(item.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect(item.id);
              }}
              className={cn(
                "w-full cursor-pointer rounded-lg border p-3 text-left transition-colors hover:bg-accent",
                selected && "border-primary bg-accent",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">
                      {item.title || "Không có tiêu đề"}
                    </span>
                    <ItemTypeBadge type={item.type} />
                  </div>
                  {item.content.trim() && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {item.content}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Cập nhật: {formatDate(item.updatedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Xóa mục ${item.title || "không có tiêu đề"}`}
                  title="Xóa mục"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(item.id);
                  }}
                  className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
