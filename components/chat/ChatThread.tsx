/**
 * components/chat/ChatThread.tsx — Khung hiển thị đoạn chat (assistant-ui).
 *
 * Dùng primitives của `@assistant-ui/react` 0.15.38: `ThreadPrimitive`,
 * `MessagePrimitive`, `ActionBarPrimitive`. Không dùng component registry
 * `@/components/assistant-ui/*` (chưa có trong scaffold) để module chat
 * tự đứng được.
 */

"use client";

import {
  ActionBarPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
} from "@assistant-ui/react";
import { ArrowDown, Copy, MessageSquare, RefreshCw } from "lucide-react";

function UserMessage() {
  return (
    <MessagePrimitive.Root className="mb-4 flex justify-end">
      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground">
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="mb-4 flex flex-col gap-1">
      <div className="max-w-[95%] rounded-2xl rounded-bl-sm border bg-card px-4 py-2.5 text-sm whitespace-pre-wrap">
        <MessagePrimitive.Parts
          components={{
            // Ở @assistant-ui/react 0.15.38, component Text nhận trực tiếp
            // các field của part làm props (không bọc trong `{ part }`).
            Text: ({ text }) => (
              <span className="whitespace-pre-wrap">{text}</span>
            ),
          }}
        />
      </div>
      <ActionBarPrimitive.Root className="flex items-center gap-1 pl-1 text-muted-foreground">
        <ActionBarPrimitive.Copy
          className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-accent hover:text-accent-foreground"
          title="Sao chép câu trả lời"
        >
          <Copy className="h-3.5 w-3.5" />
          Sao chép
        </ActionBarPrimitive.Copy>
        <ActionBarPrimitive.Reload
          className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-accent hover:text-accent-foreground"
          title="Tạo lại câu trả lời"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Tạo lại
        </ActionBarPrimitive.Reload>
      </ActionBarPrimitive.Root>
    </MessagePrimitive.Root>
  );
}

export function ChatThread() {
  return (
    <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
      <ThreadPrimitive.Viewport className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <ThreadPrimitive.Empty>
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <MessageSquare className="h-10 w-10 text-muted-foreground" />
            <p className="text-lg font-semibold">Xin chào! Bắt đầu trò chuyện nhé.</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Hỏi bất cứ điều gì — trợ lý trả lời bằng tiếng Việt. Bạn có thể
              chọn model miễn phí, nhập key của mình (BYOK) hoặc đính kèm file
              text nhỏ để AI đọc cùng.
            </p>
            <div className="flex flex-wrap justify-center gap-2 text-xs">
              <span className="rounded-full border px-3 py-1">
                “Bây giờ là mấy giờ?”
              </span>
              <span className="rounded-full border px-3 py-1">
                “Tóm tắt giúp tôi đoạn văn này”
              </span>
              <span className="rounded-full border px-3 py-1">
                “Giải thích quang hợp đơn giản”
              </span>
            </div>
          </div>
        </ThreadPrimitive.Empty>

        <ThreadPrimitive.Messages
          components={{ UserMessage, AssistantMessage }}
        />
      </ThreadPrimitive.Viewport>

      <ThreadPrimitive.ScrollToBottom asChild>
        <button
          type="button"
          className="mx-auto mb-2 flex items-center gap-1 rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground shadow-sm hover:bg-accent"
        >
          <ArrowDown className="h-3.5 w-3.5" />
          Xuống cuối
        </button>
      </ThreadPrimitive.ScrollToBottom>
    </ThreadPrimitive.Root>
  );
}
