/**
 * components/chat/ChatComposer.tsx — Ô nhập + nút gửi của chat.
 *
 * Không dùng `ComposerPrimitive` mà tự quản lý ô nhập và gửi qua runtime
 * `useAui()` — để nội dung file đính kèm (đọc bằng `lib/ai/attachments.ts`)
 * được chèn vào đầu tin nhắn trước khi gửi, và để nút Gửi/Dừng hoạt động
 * đúng với trạng thái `isRunning` của thread.
 */

"use client";

import { useState } from "react";
import { useAui, useAuiState } from "@assistant-ui/react";
import { Paperclip, SendHorizonal, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  buildAttachmentContextBlock,
  type AttachmentContext,
} from "@/lib/ai/attachments";

interface ChatComposerProps {
  attachments: AttachmentContext[];
  /** Gọi sau khi một tin nhắn đã gửi đi (để page xóa chip file đính kèm). */
  onAttachmentsConsumed: () => void;
  /** Mở hộp chọn file (nút kẹp giấy) — page sở hữu `<input type="file">`. */
  onAttachClick: () => void;
}

export function ChatComposer({
  attachments,
  onAttachmentsConsumed,
  onAttachClick,
}: ChatComposerProps) {
  const aui = useAui();
  const isRunning = useAuiState((s) => s.thread.isRunning);
  const [input, setInput] = useState("");

  const send = () => {
    const text = input.trim();
    const contextBlock = buildAttachmentContextBlock(attachments);
    const full = [contextBlock, text].filter(Boolean).join("\n\n");
    if (!full) return;

    aui.thread.append({
      role: "user",
      content: [{ type: "text", text: full }],
    });
    setInput("");
    onAttachmentsConsumed();
  };

  return (
    <div className="flex items-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={onAttachClick}
        title="Đính kèm file (.txt/.md/.json ≤ 200KB đọc được nội dung; PDF/DOCX/ảnh chỉ ghi tên)"
      >
        <Paperclip className="h-4 w-4" />
        <span className="sr-only">Đính kèm file</span>
      </Button>

      <Textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        rows={2}
        placeholder="Nhắn tin cho AI… (Enter để gửi, Shift+Enter để xuống dòng)"
        aria-label="Nhắn tin cho AI"
        className="min-h-[64px] flex-1 resize-none"
      />

      {isRunning ? (
        <Button
          type="button"
          variant="destructive"
          onClick={() => aui.thread.cancelRun()}
          title="Dừng tạo câu trả lời"
        >
          <Square className="h-4 w-4" />
          Dừng
        </Button>
      ) : (
        <Button
          type="button"
          onClick={send}
          disabled={!input.trim() && attachments.length === 0}
          title="Gửi tin nhắn"
        >
          <SendHorizonal className="h-4 w-4" />
          Gửi
        </Button>
      )}
    </div>
  );
}
