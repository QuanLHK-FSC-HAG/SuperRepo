/**
 * app/(workspace)/education/page.tsx — Workspace nghiên cứu đa năng (Giai đoạn 6).
 *
 * BỎ HOÀN TOÀN cách nhìn giáo dục: không gắn môn học, không nội dung chương
 * trình, không soạn giáo án. Đây chỉ là khung + giao diện cơ bản linh hoạt:
 * danh sách mục nghiên cứu tự do (tài liệu / câu hỏi / ma trận đề / ghi chú /
 * nhiệm vụ), dùng được cho nghiên cứu khoa học AI bất kỳ.
 *
 * Bản tạm: dữ liệu chỉ lưu trên localStorage của trình duyệt này, chưa nối
 * server, chưa đồng bộ — đang chờ định hướng. Không gọi API server nào.
 * Nút "Hỏi AI" chỉ là link sang trang /chat, không tự gọi AI.
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, FlaskConical, MessageSquareText, Pencil, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ItemEditor } from "@/components/education/ItemEditor";
import { ItemList } from "@/components/education/ItemList";
import { ItemTypeBadge } from "@/components/education/ItemTypeBadge";
import {
  exportItemMarkdown,
  loadResearchItems,
  saveResearchItems,
} from "@/lib/education/store";
import {
  createResearchItem,
  RESEARCH_ITEM_TYPES,
  RESEARCH_ITEM_TYPE_LABELS,
  updateResearchItem,
  type NewResearchItemInput,
  type ResearchItem,
  type ResearchItemType,
} from "@/lib/education/types";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("vi-VN");
}

/** Tên file an toàn từ tiêu đề, ví dụ "Ma tran de 1.md". */
function fileNameFor(item: ResearchItem): string {
  const slug = item.title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `${slug || "muc-nghien-cuu"}.md`;
}

function downloadMarkdown(item: ResearchItem) {
  const blob = new Blob([exportItemMarkdown(item)], {
    type: "text/markdown;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameFor(item);
  a.click();
  URL.revokeObjectURL(url);
}

type Mode = "view" | "edit" | "create";

export default function EducationPage() {
  const [items, setItems] = useState<ResearchItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [typeFilter, setTypeFilter] = useState<ResearchItemType | "all">("all");

  // Đọc dữ liệu đã lưu sau khi mount (client-only): lần render đầu (SSR +
  // hydrate) luôn dùng danh sách rỗng, dữ liệu đã lưu chỉ áp sau khi mount.
  useEffect(() => {
    queueMicrotask(() => {
       
      setItems(loadResearchItems());
    });
  }, []);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  const visibleItems = useMemo(
    () =>
      typeFilter === "all"
        ? items
        : items.filter((i) => i.type === typeFilter),
    [items, typeFilter],
  );

  function persist(next: ResearchItem[]) {
    setItems(next);
    saveResearchItems(next);
  }

  function handleSave(input: NewResearchItemInput) {
    if (mode === "create") {
      const created = createResearchItem(input);
      persist([created, ...items]);
      setSelectedId(created.id);
      setMode("view");
    } else if (selected) {
      const updated = updateResearchItem(selected, input);
      persist(items.map((i) => (i.id === updated.id ? updated : i)));
      setMode("view");
    }
  }

  function handleDelete(id: string) {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    if (!window.confirm(`Xóa mục “${target.title || "không có tiêu đề"}”?`)) return;
    persist(items.filter((i) => i.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
      setMode("view");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <FlaskConical className="h-6 w-6" />
        <h1 className="text-2xl font-bold tracking-tight">Workspace nghiên cứu</h1>
        <Badge variant="secondary">Bản tạm</Badge>
      </div>

      <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
        Bản tạm — chỉ lưu trên trình duyệt này, chưa đồng bộ server, đang chờ
        định hướng.
      </p>

      <p className="text-sm text-muted-foreground">
        Không gian đa năng cho nghiên cứu khoa học AI bất kỳ — soạn tài liệu,
        tạo câu hỏi, ma trận đề, ghi chú hay nhiệm vụ, không gắn với môn học
        hay lĩnh vực cụ thể nào.
      </p>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Cột trái: bộ lọc + danh sách mục */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Danh sách mục ({visibleItems.length})</CardTitle>
              <Button
                size="sm"
                onClick={() => {
                  setSelectedId(null);
                  setMode("create");
                }}
              >
                <Plus className="h-4 w-4" />
                Mục mới
              </Button>
            </div>
            <CardDescription>
              Bấm vào một mục để xem và chỉnh sửa.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant={typeFilter === "all" ? "default" : "outline"}
                onClick={() => setTypeFilter("all")}
              >
                Tất cả
              </Button>
              {RESEARCH_ITEM_TYPES.map((t) => (
                <Button
                  key={t}
                  size="sm"
                  variant={typeFilter === t ? "default" : "outline"}
                  onClick={() => setTypeFilter(t)}
                >
                  {RESEARCH_ITEM_TYPE_LABELS[t]}
                </Button>
              ))}
            </div>
            <ItemList
              items={visibleItems}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                setMode("view");
              }}
              onDelete={handleDelete}
            />
          </CardContent>
        </Card>

        {/* Cột phải: xem / tạo / sửa */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>
              {mode === "create"
                ? "Tạo mục mới"
                : mode === "edit"
                  ? "Sửa mục"
                  : selected
                    ? selected.title || "Không có tiêu đề"
                    : "Chưa chọn mục"}
            </CardTitle>
            {mode === "view" && selected && (
              <CardDescription>
                <span className="flex flex-wrap items-center gap-2">
                  <ItemTypeBadge type={selected.type} />
                  <span>Tạo lúc: {formatDate(selected.createdAt)}</span>
                  <span>Cập nhật: {formatDate(selected.updatedAt)}</span>
                </span>
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            {mode === "create" && (
              <ItemEditor
                item={null}
                onSave={handleSave}
                onCancel={() => setMode("view")}
              />
            )}

            {mode === "edit" && selected && (
              <ItemEditor
                item={selected}
                onSave={handleSave}
                onCancel={() => setMode("view")}
              />
            )}

            {mode === "view" && selected && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setMode("edit")}>
                    <Pencil className="h-4 w-4" />
                    Sửa
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => downloadMarkdown(selected)}
                  >
                    <Download className="h-4 w-4" />
                    Xuất Markdown
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/chat">
                      <MessageSquareText className="h-4 w-4" />
                      Hỏi AI
                    </Link>
                  </Button>
                </div>
                {selected.content.trim() ? (
                  <pre className="whitespace-pre-wrap break-words rounded-lg border bg-muted/50 p-4 font-sans text-sm">
                    {selected.content}
                  </pre>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Mục này chưa có nội dung. Bấm “Sửa” để thêm nội dung.
                  </p>
                )}
              </div>
            )}

            {mode === "view" && !selected && (
              <p className="text-sm text-muted-foreground">
                Chọn một mục bên trái để xem, hoặc bấm “Mục mới” để tạo mục
                nghiên cứu đầu tiên.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
