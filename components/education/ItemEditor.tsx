"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  RESEARCH_ITEM_TYPES,
  RESEARCH_ITEM_TYPE_LABELS,
  type NewResearchItemInput,
  type ResearchItem,
  type ResearchItemType,
} from "@/lib/education/types";

interface ItemEditorProps {
  /** Mục đang sửa; null khi tạo mục mới. */
  item: ResearchItem | null;
  onSave: (input: NewResearchItemInput) => void;
  onCancel: () => void;
}

export function ItemEditor({ item, onSave, onCancel }: ItemEditorProps) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [type, setType] = useState<ResearchItemType>(item?.type ?? "note");
  const [content, setContent] = useState(item?.content ?? "");
  const [error, setError] = useState<string | null>(null);

  function handleSave() {
    if (!title.trim()) {
      setError("Vui lòng nhập tiêu đề cho mục.");
      return;
    }
    onSave({ title, type, content });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="research-title">Tiêu đề</Label>
        <Input
          id="research-title"
          value={title}
          placeholder="Ví dụ: So sánh hiệu quả hai mô hình tóm tắt văn bản"
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="research-type">Loại mục</Label>
        <select
          id="research-type"
          value={type}
          onChange={(e) => setType(e.target.value as ResearchItemType)}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {RESEARCH_ITEM_TYPES.map((t) => (
            <option key={t} value={t}>
              {RESEARCH_ITEM_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="research-content">Nội dung</Label>
        <Textarea
          id="research-content"
          rows={10}
          value={content}
          placeholder="Viết nội dung tự do ở đây (hỗ trợ Markdown)…"
          onChange={(e) => setContent(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Nội dung tự do, không theo mẫu cố định — dùng cho nghiên cứu khoa
          học AI bất kỳ.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <Button onClick={handleSave}>{item ? "Lưu thay đổi" : "Tạo mục"}</Button>
        <Button variant="outline" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </div>
  );
}
