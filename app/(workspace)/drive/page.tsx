/**
 * app/(workspace)/drive/page.tsx — Quản lý Google Drive (Giai đoạn 2).
 *
 * Thay trang placeholder của nhóm Scaffold. Giao diện tiếng Việt:
 *  - Trạng thái kết nối + nút "Kết nối Drive" (đăng nhập Google) / "Ngắt kết nối".
 *  - Nút mở Google Picker chọn file từ Drive của người dùng.
 *  - Danh sách file (tên, loại, ngày sửa) — bấm file để xem nội dung text.
 *  - Form tạo file text mới trên Drive.
 *
 * Mọi trạng thái chưa cấu hình đều hiển thị rõ, không giả dữ liệu: chưa
 * đăng nhập / chưa kết nối Drive / API trả lỗi đều có thông báo riêng.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { HardDrive, Link2Off, Loader2, RefreshCw, Search } from "lucide-react";

import { SignInButton } from "@/components/auth/sign-in-button";
import { FileList } from "@/components/drive/FileList";
import { PickerButton } from "@/components/drive/PickerButton";
import { UploadForm } from "@/components/drive/UploadForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { DriveFile } from "@/lib/drive/client";
import type { PickedDriveFile } from "@/lib/drive/picker";
import { vi } from "@/lib/i18n/vi";

type ConnectionStatus = "loading" | "connected" | "not-connected" | "error";

interface ViewedFile {
  id: string;
  name: string;
  mimeType: string;
  content: string;
}

function readApiError(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    return data.error;
  }
  return fallback;
}

export default function DrivePage() {
  const [status, setStatus] = useState<ConnectionStatus>("loading");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [search, setSearch] = useState("");
  const [viewed, setViewed] = useState<ViewedFile | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const loadFiles = useCallback(async (query?: string) => {
    // Không gọi setLoadingFiles(true) ở đây: hàm này được gọi từ effect
    // lúc mở trang (loadingFiles đã khởi tạo là true); các chỗ gọi từ
    // sự kiện (tìm/tải lại) tự đặt loadingFiles(true) trước khi gọi.
    try {
      const url = query?.trim()
        ? `/api/drive?q=${encodeURIComponent(query.trim())}`
        : "/api/drive";
      const res = await fetch(url);
      const data: unknown = await res.json().catch(() => null);
      if (res.status === 401) {
        setStatus("not-connected");
        setStatusMessage(readApiError(data, "Bạn chưa đăng nhập."));
        setFiles([]);
        return;
      }
      if (res.status === 503) {
        setStatus("not-connected");
        setStatusMessage(
          readApiError(data, "Drive chưa được kết nối."),
        );
        setFiles([]);
        return;
      }
      if (!res.ok) {
        setStatus("error");
        setStatusMessage(readApiError(data, "Không tải được danh sách file."));
        return;
      }
      const list = (data as { files: DriveFile[] }).files ?? [];
      setFiles(list);
      setStatus("connected");
      setStatusMessage(null);
    } catch {
      setStatus("error");
      setStatusMessage("Không kết nối được máy chủ. Kiểm tra lại mạng rồi thử lại.");
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    // Await loader trong async IIFE (xem ghi chú ở trang Documents):
    // rule react-hooks/set-state-in-effect báo lỗi nếu gọi trực tiếp.
    void (async () => {
      await loadFiles();
    })();
  }, [loadFiles]);

  async function handleSelect(file: DriveFile) {
    setViewed(null);
    setContentError(null);
    setLoadingContent(true);
    try {
      const res = await fetch(`/api/drive/${encodeURIComponent(file.id)}`);
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(readApiError(data, "Không đọc được nội dung file."));
      }
      const content = (data as { file: ViewedFile }).file;
      setViewed(content);
    } catch (err) {
      setContentError(err instanceof Error ? err.message : "Không đọc được nội dung file.");
      if (err instanceof Error && err.message.includes("Phiên Google đã hết hạn")) {
        setStatus("not-connected");
        setStatusMessage(err.message);
      }
    } finally {
      setLoadingContent(false);
    }
  }

  function handlePicked(picked: PickedDriveFile) {
    // Tải lại danh sách để file vừa chọn (nếu mới) xuất hiện, rồi mở nội dung.
    setLoadingFiles(true);
    loadFiles(search);
    handleSelect({ id: picked.id, name: picked.name, mimeType: picked.mimeType });
  }

  function handleUploaded(file: DriveFile) {
    setFiles((prev) => [file, ...prev.filter((item) => item.id !== file.id)]);
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      const res = await fetch("/api/drive/disconnect", { method: "POST" });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(readApiError(data, "Không ngắt được kết nối Drive."));
      }
      const message =
        data && typeof data === "object" && "message" in data && typeof data.message === "string"
          ? data.message
          : "Đã ngắt kết nối Google Drive.";
      setStatus("not-connected");
      setStatusMessage(message);
      setFiles([]);
      setViewed(null);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Không ngắt được kết nối Drive.");
    } finally {
      setDisconnecting(false);
    }
  }

  const connected = status === "connected";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <HardDrive className="h-6 w-6" />
        <h1 className="text-2xl font-bold tracking-tight">{vi.modules.drive.name}</h1>
        {status === "loading" ? (
          <Badge variant="secondary">Đang kiểm tra…</Badge>
        ) : connected ? (
          <Badge>Đã kết nối</Badge>
        ) : (
          <Badge variant="secondary">{vi.status.notConfigured}</Badge>
        )}
        <div className="ml-auto flex items-center gap-2">
          {connected ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setLoadingFiles(true);
                  loadFiles(search);
                }}
                disabled={loadingFiles}
              >
                <RefreshCw className="h-4 w-4" />
                Tải lại
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDisconnect}
                disabled={disconnecting}
              >
                {disconnecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Link2Off className="h-4 w-4" />
                )}
                Ngắt kết nối
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {/* Trạng thái chưa kết nối */}
      {status !== "loading" && !connected ? (
        <Card>
          <CardHeader>
            <CardTitle>Chưa kết nối Google Drive</CardTitle>
            <CardDescription>
              {statusMessage ??
                "Đăng nhập bằng tài khoản Google và đồng ý quyền truy cập Drive để duyệt, đọc và tạo file."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="max-w-xs">
              <SignInButton callbackUrl="/drive" label="Kết nối Drive" />
            </div>
            <p className="text-xs text-muted-foreground">
              SuperRepo chỉ xin quyền <code>drive.file</code>: chỉ đọc/ghi file do SuperRepo tạo
              hoặc file bạn đã mở bằng SuperRepo — không đọc toàn bộ Drive của bạn.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {status === "error" && statusMessage ? (
        <Card>
          <CardContent className="pt-6 text-sm text-destructive">{statusMessage}</CardContent>
        </Card>
      ) : null}

      {connected ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Chọn file từ Drive</CardTitle>
              <CardDescription>
                Mở Google Picker để chọn file, hoặc tìm file theo tên trong danh sách bên dưới.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <PickerButton onPicked={handlePicked} />
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setLoadingFiles(true);
                      loadFiles(search);
                    }
                  }}
                  placeholder="Tìm file theo tên… (Enter để tìm)"
                  className="pl-9"
                  aria-label="Tìm file theo tên"
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setLoadingFiles(true);
                  loadFiles(search);
                }}
                disabled={loadingFiles}
              >
                Tìm
              </Button>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Danh sách file</CardTitle>
                <CardDescription>
                  {files.length > 0
                    ? `${files.length} file — bấm một file để xem nội dung text.`
                    : "Danh sách file trên Drive của bạn."}
                </CardDescription>
              </CardHeader>
              <CardContent className="px-0 pb-2 sm:px-2">
                <FileList
                  files={files}
                  selectedId={viewed?.id ?? null}
                  loading={loadingFiles}
                  onSelect={handleSelect}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Nội dung file</CardTitle>
                <CardDescription>
                  {viewed ? viewed.name : "Chưa chọn file nào."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingContent ? (
                  <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang tải nội dung…
                  </div>
                ) : contentError ? (
                  <p className="text-sm text-destructive">{contentError}</p>
                ) : viewed ? (
                  <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/50 p-4 text-sm">
                    {viewed.content || "(File trống.)"}
                  </pre>
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Bấm một file trong danh sách để xem nội dung text tại đây.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Tạo file text mới</CardTitle>
              <CardDescription>
                Tạo file text mới trên Google Drive của bạn (file sẽ thuộc quyền sở hữu của bạn).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <UploadForm onUploaded={handleUploaded} />
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
