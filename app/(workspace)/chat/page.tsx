/**
 * app/(workspace)/chat/page.tsx — Trang AI Chat (tiếng Việt).
 *
 * Nối AI SDK v7 với assistant-ui qua `@assistant-ui/ai-sdk` 0.0.20
 * (`useChatRuntime` + `AssistantChatTransport`, đã đối chiếu với file
 * `.d.ts` đã cài). Model + key BYOK được gửi kèm mỗi request qua
 * `prepareSendMessagesRequest`. Transport được tạo lại khi model/key đổi;
 * `useChatRuntime` bọc nó bằng DynamicChatTransport nên phiên chat không bị
 * tạo lại và không mất lịch sử.
 *
 * Key BYOK chỉ đọc từ `sessionStorage` sau khi mount (client-only), không
 * bao giờ đọc lúc build/SSR. Model đã chọn lưu `localStorage` (không nhạy cảm).
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import type { UIMessage } from "ai";
import { AssistantRuntimeProvider } from "@assistant-ui/react";
import {
  AssistantChatTransport,
  useAISDKError,
  useChatRuntime,
} from "@assistant-ui/ai-sdk";
import { AlertTriangle, KeyRound, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AttachmentBar } from "@/components/chat/AttachmentBar";
import { ByokPanel, byokStorageKey } from "@/components/chat/ByokPanel";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ChatThread } from "@/components/chat/ChatThread";
import { ModelPicker } from "@/components/chat/ModelPicker";
import {
  DEFAULT_MODEL_ID,
  FREE_MODELS,
  getAvailableModels,
  type ProviderId,
} from "@/lib/ai/models";
import {
  readAttachment,
  type AttachmentContext,
} from "@/lib/ai/attachments";

const MODEL_STORAGE_KEY = "superrepo:chat:model";

const GREETING_MESSAGES: UIMessage[] = [
  {
    id: "chao-mung",
    role: "assistant",
    parts: [
      {
        type: "text",
        text: "Xin chào! Tôi là trợ lý AI của SuperRepo. Bạn có thể hỏi bất cứ điều gì bằng tiếng Việt, chọn model miễn phí ở trên, hoặc nhập key của mình (BYOK) để dùng quota riêng.",
      },
    ],
  },
];

interface ApiErrorBody {
  error?: string;
  code?: string;
}

/**
 * Dịch lỗi chat thành thông báo tiếng Việt rõ ràng.
 *
 * Đã kiểm chứng với `ai` 7.0.183: khi route trả HTTP lỗi, transport ném
 * `APICallError` mà `message` chính là body JSON `{ error, code }` của
 * route, nên parse JSON để lấy đúng thông báo + mã lỗi của server.
 */
export function describeChatError(error: Error): string {
  let body: ApiErrorBody = {};
  try {
    const parsed: unknown = JSON.parse(error.message);
    if (parsed && typeof parsed === "object") body = parsed as ApiErrorBody;
  } catch {
    // message không phải JSON — rơi xuống đối chiếu chuỗi bên dưới.
  }

  const code = body.code ?? "";
  const serverMessage = body.error ?? "";
  const raw = error.message;

  if (code === "RATE_LIMITED" || /429|quota|rate limit/i.test(raw)) {
    return "Bạn đã hết lượt miễn phí trong giờ này (30 tin nhắn/giờ khi dùng key chung). Thử lại sau hoặc nhập key của bạn (BYOK) để tiếp tục không giới hạn.";
  }
  if (code === "NO_API_KEY" || /chưa cấu hình key|chưa cấu hình/i.test(serverMessage + raw)) {
    return "Chat chưa được cấu hình key. Nhập key của bạn (BYOK) ở khung bên dưới, hoặc cấu hình key trên server khi triển khai.";
  }
  if (code === "UNAUTHORIZED" || /401|chưa đăng nhập/i.test(raw)) {
    return "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng chat.";
  }
  if (code === "MODEL_NOT_ALLOWED") {
    return serverMessage || "Model này không được phép dùng.";
  }
  if (serverMessage) return serverMessage;
  return raw.length > 300 ? `${raw.slice(0, 300)}…` : raw;
}

function providerOf(modelId: string): ProviderId {
  return (
    FREE_MODELS.find((m) => m.id === modelId)?.provider ?? "gemini"
  );
}

export default function ChatPage() {
  const [modelId, setModelId] = useState<string>(DEFAULT_MODEL_ID);
  const [byokKeys, setByokKeys] = useState<Record<ProviderId, string>>({
    gemini: "",
    openrouter: "",
    ollama: "",
  });
  const [attachments, setAttachments] = useState<AttachmentContext[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showByok, setShowByok] = useState(false);

  // Đọc lựa chọn đã lưu — CHỈ sau khi mount (client-only, không đọc lúc build/SSR).
  // Đặt setState trong queueMicrotask để tránh "cascading render": lần render
  // đầu (SSR + hydrate) luôn dùng giá trị mặc định, lựa chọn đã lưu chỉ áp
  // sau khi mount, không gây lệch hydration.
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const savedModel = localStorage.getItem(MODEL_STORAGE_KEY);
        if (
          savedModel &&
          getAvailableModels().some((m) => m.id === savedModel)
        ) {
          setModelId(savedModel);
        }
        setByokKeys({
          gemini: sessionStorage.getItem(byokStorageKey("gemini")) ?? "",
          openrouter:
            sessionStorage.getItem(byokStorageKey("openrouter")) ?? "",
          ollama: "",
        });
      } catch {
        // Trình duyệt chặn storage — chat vẫn chạy, chỉ không nhớ lựa chọn.
      }
    });
  }, []);

  // Đồng bộ lựa chọn model ra localStorage (không nhạy cảm).
  useEffect(() => {
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, modelId);
    } catch {
      // Bỏ qua khi storage bị chặn.
    }
  }, [modelId]);

  // Transport được tạo lại khi model/key đổi. `useChatRuntime` bọc transport
  // bằng DynamicChatTransport nên đổi transport không tạo lại phiên chat và
  // không mất lịch sử đoạn chat đang mở — vì vậy không cần giữ model/key
  // trong ref (đọc ref trong render sẽ bị lint `react-hooks/refs` chặn).
  const transport = useMemo(
    () =>
      new AssistantChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: (options) => ({
          ...options,
          body: {
            ...options.body,
            modelId,
            // Key BYOK chỉ đi theo request này (body), không lưu server.
            byokKey: byokKeys[providerOf(modelId)] || undefined,
          },
        }),
      }),
    [modelId, byokKeys],
  );

  const runtime = useChatRuntime({
    transport,
    messages: GREETING_MESSAGES,
    onError: (error) => setChatError(describeChatError(error)),
  });

  const handleByokChange = (provider: ProviderId, value: string) => {
    setByokKeys((prev) => ({ ...prev, [provider]: value }));
    try {
      if (value) sessionStorage.setItem(byokStorageKey(provider), value);
      else sessionStorage.removeItem(byokStorageKey(provider));
    } catch {
      // Bỏ qua khi storage bị chặn.
    }
  };

  const handleClearByok = (provider: ProviderId) => {
    handleByokChange(provider, "");
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    setAttachError(null);
    for (const file of [...files]) {
      try {
        const att = await readAttachment(file);
        setAttachments((prev) => [...prev, att]);
      } catch (err) {
        setAttachError(
          err instanceof Error ? err.message : `Không đọc được file ${file.name}.`,
        );
      }
    }
  };

  return (
    <>
      <AssistantRuntimeProvider runtime={runtime}>
        <ChatView
          modelId={modelId}
          onModelChange={(id) => {
            setModelId(id);
            setChatError(null);
          }}
          byokKeys={byokKeys}
          onByokChange={handleByokChange}
          onClearByok={handleClearByok}
          showByok={showByok}
          onToggleByok={() => setShowByok((v) => !v)}
          attachments={attachments}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onAttachmentsConsumed={() => setAttachments([])}
          onAttachClick={() =>
            document.getElementById("chat-file-input")?.click()
          }
          attachError={attachError}
          onDismissAttachError={() => setAttachError(null)}
          chatError={chatError}
          onDismissChatError={() => setChatError(null)}
        />
      </AssistantRuntimeProvider>

      {/* Input file ẩn — đặt ngoài ChatView để không phải truyền ref qua props. */}
      <input
        id="chat-file-input"
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );
}

interface ChatViewProps {
  modelId: string;
  onModelChange: (id: string) => void;
  byokKeys: Record<ProviderId, string>;
  onByokChange: (provider: ProviderId, value: string) => void;
  onClearByok: (provider: ProviderId) => void;
  showByok: boolean;
  onToggleByok: () => void;
  attachments: AttachmentContext[];
  onRemoveAttachment: (id: string) => void;
  onAttachmentsConsumed: () => void;
  onAttachClick: () => void;
  attachError: string | null;
  onDismissAttachError: () => void;
  chatError: string | null;
  onDismissChatError: () => void;
}

/**
 * Component con nằm trong `AssistantRuntimeProvider` để đọc lỗi của runtime
 * qua `useAISDKError()` (hook này bắt buộc phải ở dưới provider).
 */
function ChatView(props: ChatViewProps) {
  const aiSdkError = useAISDKError();
  const errorToShow =
    props.chatError ??
    (aiSdkError ? describeChatError(aiSdkError) : null);

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-3 md:h-[calc(100vh-2rem)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Chat</h1>
          <p className="text-sm text-muted-foreground">
            Trò chuyện với AI bằng tiếng Việt — model miễn phí, có thể dùng
            key của bạn (BYOK).
          </p>
        </div>
        <Button
          type="button"
          variant={props.showByok ? "secondary" : "outline"}
          onClick={props.onToggleByok}
        >
          <KeyRound className="h-4 w-4" />
          Key của bạn (BYOK)
        </Button>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <ModelPicker value={props.modelId} onChange={props.onModelChange} />
        {props.showByok && (
          <div className="w-full lg:max-w-md">
            <ByokPanel
              keys={props.byokKeys}
              onKeyChange={props.onByokChange}
              onClearKey={props.onClearByok}
            />
          </div>
        )}
      </div>

      {errorToShow && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <p className="flex-1">{errorToShow}</p>
          <button
            type="button"
            onClick={props.onDismissChatError}
            className="rounded p-1 hover:bg-accent"
            aria-label="Đóng thông báo lỗi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {props.attachError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">{props.attachError}</p>
          <button
            type="button"
            onClick={props.onDismissAttachError}
            className="rounded p-1 hover:bg-accent"
            aria-label="Đóng thông báo lỗi file"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col rounded-lg border bg-background">
        <ChatThread />
        <div className="space-y-2 border-t p-3">
          <AttachmentBar
            attachments={props.attachments}
            onRemove={props.onRemoveAttachment}
          />
          <ChatComposer
            attachments={props.attachments}
            onAttachmentsConsumed={props.onAttachmentsConsumed}
            onAttachClick={props.onAttachClick}
          />
          <p className="text-xs text-muted-foreground">
            Key BYOK (nếu có) chỉ lưu trong phiên trình duyệt này và chỉ gửi
            kèm request chat. Model miễn phí có giới hạn của nhà cung cấp; nội
            dung gửi qua model free có thể được dùng để train model — đừng gửi
            dữ liệu nhạy cảm.
          </p>
        </div>
      </div>
    </div>
  );
}
