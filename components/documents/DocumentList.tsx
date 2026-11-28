/**
 * components/documents/DocumentList.tsx — Danh sách tài liệu đã lưu.
 */

"use client";

import { FileText } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface DocumentItem {
  id: string;
  title: string;
  source: string;
  createdAt: string;
}

interface DocumentListProps {
  documents: DocumentItem[];
  selectedId: string | null;
  onSelect: (doc: DocumentItem) => void;
  loading: boolean;
}

export function DocumentList({
  documents,
  selectedId,
  onSelect,
  loading,
}: DocumentListProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tài liệu của bạn</CardTitle>
        <CardDescription>
          Bấm vào một tài liệu để hỏi đáp hoặc tóm tắt.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Đang tải danh sách…</p>
        ) : documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Chưa có tài liệu nào. Hãy tải file PDF, DOCX hoặc XLSX lên ở trên.
          </p>
        ) : (
          <ul className="space-y-2">
            {documents.map((doc) => (
              <li key={doc.id}>
                <button
                  type="button"
                  onClick={() => onSelect(doc)}
                  className={`flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                    selectedId === doc.id
                      ? "border-primary bg-accent"
                      : "border-input hover:bg-accent"
                  }`}
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{doc.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {doc.source} ·{" "}
                      {new Date(doc.createdAt).toLocaleDateString("vi-VN")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
