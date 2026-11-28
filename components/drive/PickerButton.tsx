/**
 * components/drive/PickerButton.tsx — Nút mở Google Picker chọn file Drive.
 *
 * Luồng: lấy access token + API key từ server qua `GET /api/drive/token`
 * (không hard-code) → mở Picker bằng `lib/drive/picker.ts` → file được
 * chọn trả về cho trang cha qua `onPicked` để tải nội dung.
 *
 * Scope `drive.file`: Picker CHỈ thấy file do SuperRepo tạo hoặc file
 * người dùng đã mở bằng SuperRepo — ghi rõ trong ghi chú dưới nút.
 */
"use client";

import { useState } from "react";
import { FolderOpen, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { openDrivePicker, type PickedDriveFile } from "@/lib/drive/picker";

type PickerButtonProps = {
  onPicked: (file: PickedDriveFile) => void;
  disabled?: boolean;
};

export function PickerButton({ onPicked, disabled }: PickerButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/drive/token");
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : "Không lấy được thông tin kết nối Drive.";
        throw new Error(message);
      }
      const { accessToken, apiKey } = data as { accessToken: string; apiKey: string };
      await openDrivePicker({
        apiKey,
        accessToken,
        onPick: (file) => onPicked(file),
        onCancel: () => setLoading(false),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không mở được Google Picker.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <Button type="button" variant="outline" onClick={handleClick} disabled={disabled || loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderOpen className="h-4 w-4" />}
        Chọn file bằng Google Picker
      </Button>
      <p className="text-xs text-muted-foreground">
        Picker chỉ thấy file do SuperRepo tạo hoặc file bạn đã mở bằng SuperRepo (quyền
        drive.file).
      </p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
