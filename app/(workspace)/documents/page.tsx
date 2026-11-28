/**
 * app/(workspace)/documents/page.tsx — Trang Tài liệu (AI Documents, Giai đoạn 3).
 *
 * Giao diện tiếng Việt:
 * - Kéo-thả/chọn file (PDF/DOCX/XLSX) — trích xuất phía trình duyệt.
 * - Danh sách tài liệu đã lưu; bấm vào tài liệu để hỏi đáp + tóm tắt.
 * - Mọi trạng thái chưa cấu hình (database, embedding, MarkItDown, Drive)
 *   đều hiển thị rõ, không giả lập kết quả.
 *
 * LƯU Ý tích hợp Drive: `lib/drive/client` do nhóm Drive làm song song —
 * `DriveClient` có đúng `uploadText(name, content, mimeType?)` và
 * `listFiles()` như spec, nhưng `getDriveClient` thật nhận `NextRequest`
 * (`getDriveClient(req)`, đọc access token từ JWT) chứ không phải
 * `getDriveClient()` không tham số như spec ban đầu — parent lưu ý khi ráp.
 * Trang này gọi Drive QUA API route của nhóm Drive (không import
 * `lib/drive/client` trực tiếp từ client):
 * - GET /api/drive (liệt kê file) để thăm dò kết nối lúc mở trang:
 *   200 = đã kết nối, 503 = chưa kết nối Drive, 401 = chưa đăng nhập.
 * - POST /api/drive/upload { name, content, mimeType } (nút "Lưu lên Drive"
 *   trong AskPanel) — 201 { file } khi lưu xong, 503 khi chưa kết nối.
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { FileText } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { AskPanel } from "@/components/documents/AskPanel";
import { DocumentList, type DocumentItem } from "@/components/documents/DocumentList";
import { DocumentUploader } from "@/components/documents/DocumentUploader";
import type { AdapterConfig } from "@/lib/adapters/types";

export default function DocumentsPage() {
  const { status: sessionStatus } = useSession();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selected, setSelected] = useState<DocumentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [embeddingConfigured, setEmbeddingConfigured] = useState<boolean | null>(null);
  const [markitdown, setMarkitdown] = useState<AdapterConfig | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);

  const loadDocuments = useCallback(async () => {
    // Không gọi setLoading(true)/setError("") ở đây: hàm này chỉ được gọi
    // từ effect lúc mở trang, mà `loading` đã khởi tạo là true; gọi
    // setState đồng bộ trong effect gây lỗi lint react-hooks/set-state-in-effect.
    try {
      const res = await fetch("/api/documents");
      const data = (await res.json()) as {
        documents?: DocumentItem[];
        embeddingConfigured?: boolean;
        markitdown?: AdapterConfig;
        error?: string;
      };
      if (res.status === 503) {
        setDbConfigured(false);
        setError(data.error ?? "Database chưa cấu hình.");
        return;
      }
      if (!res.ok) {
        throw new Error(data.error ?? `Lỗi HTTP ${res.status}.`);
      }
      setDbConfigured(true);
      setDocuments(data.documents ?? []);
      setEmbeddingConfigured(data.embeddingConfigured ?? null);
      setMarkitdown(data.markitdown ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách tài liệu.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Await loader trong async IIFE: rule react-hooks/set-state-in-effect
    // chỉ chấp nhận setState sau await — gọi `void loadDocuments()` trực
    // tiếp sẽ bị báo lỗi dù setState trong loader đã nằm sau await.
    void (async () => {
      await loadDocuments();
    })();
  }, [loadDocuments]);

  // Thăm dò trạng thái Drive qua API của nhóm Drive (GET /api/drive):
  // 200 = đã kết nối, 503 = chưa kết nối Drive, 401 = chưa đăng nhập.
  // Không coi 503/401 là lỗi — chỉ hiển thị "chưa kết nối Drive".
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/drive");
        if (!cancelled) setDriveConnected(res.ok);
      } catch {
        if (!cancelled) setDriveConnected(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleUploaded(doc: DocumentItem) {
    setDocuments((prev) => [doc, ...prev]);
    setSelected(doc);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <FileText className="h-6 w-6" />
        <h1 className="text-2xl font-bold tracking-tight">Tài liệu</h1>
        <Badge variant={dbConfigured === false ? "secondary" : "default"}>
          Database: {dbConfigured === null ? "…" : dbConfigured ? "Đã cấu hình" : "Chưa cấu hình"}
        </Badge>
        {embeddingConfigured !== null && (
          <Badge variant={embeddingConfigured ? "default" : "secondary"}>
            Embedding: {embeddingConfigured ? "Đã cấu hình" : "Chưa cấu hình"}
          </Badge>
        )}
        {markitdown && (
          <Badge variant={markitdown.status === "configured" ? "default" : "secondary"}>
            MarkItDown: {markitdown.status === "configured" ? "Đã cấu hình" : "Chưa cấu hình"}
          </Badge>
        )}
        <Badge variant={driveConnected ? "default" : "secondary"}>
          Drive: {driveConnected ? "Đã kết nối" : "Chưa kết nối Drive"}
        </Badge>
      </div>

      {sessionStatus === "unauthenticated" && (
        <p role="alert" className="rounded-md border p-3 text-sm text-muted-foreground">
          Bạn chưa đăng nhập — đăng nhập bằng tài khoản Google để tải lên và
          hỏi đáp tài liệu.
        </p>
      )}

      {dbConfigured === false && (
        <p role="alert" className="rounded-md border p-3 text-sm text-destructive">
          Database (Google Sheets) chưa cấu hình nên chưa lưu được tài liệu.
          Xem hướng dẫn trong docs/database-sheets.md. Trích xuất file phía
          trình duyệt vẫn dùng được, nhưng tài liệu sẽ không được lưu lại.
        </p>
      )}

      {error && dbConfigured !== false && (
        <p role="alert" className="rounded-md border p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <DocumentUploader
            onUploaded={handleUploaded}
            markitdownConfigured={markitdown?.status === "configured"}
            disabled={dbConfigured === false || sessionStatus === "unauthenticated"}
          />
          <DocumentList
            documents={documents}
            selectedId={selected?.id ?? null}
            onSelect={setSelected}
            loading={loading}
          />
        </div>
        <div>
          {selected ? (
            <AskPanel document={selected} driveConnected={driveConnected} />
          ) : (
            <p className="rounded-md border p-4 text-sm text-muted-foreground">
              Chọn một tài liệu ở danh sách bên trái để hỏi đáp hoặc tóm tắt.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
