/**
 * components/chat/ByokPanel.tsx — Nhập key BYOK theo từng provider.
 *
 * Key CHỈ lưu trong `sessionStorage` của trình duyệt (`superrepo:byok:<provider>`),
 * mất khi đóng tab/trình duyệt. KHÔNG gửi key đi đâu ngoài request chat tới
 * chính server này, KHÔNG lưu lên server, KHÔNG lưu vào `localStorage`.
 * Ollama chạy local nên không cần key.
 */

"use client";

import { KeyRound, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProviderId } from "@/lib/ai/models";

export const BYOK_STORAGE_PREFIX = "superrepo:byok:";

export function byokStorageKey(provider: ProviderId): string {
  return `${BYOK_STORAGE_PREFIX}${provider}`;
}

const PROVIDERS: Array<{ id: ProviderId; label: string; hint: string }> = [
  {
    id: "gemini",
    label: "Key Gemini",
    hint: "Lấy miễn phí tại Google AI Studio (aistudio.google.com)",
  },
  {
    id: "openrouter",
    label: "Key OpenRouter",
    hint: "Lấy tại openrouter.ai — model :free không cần nạp credit",
  },
];

interface ByokPanelProps {
  keys: Record<ProviderId, string>;
  onKeyChange: (provider: ProviderId, value: string) => void;
  onClearKey: (provider: ProviderId) => void;
}

export function ByokPanel({ keys, onKeyChange, onClearKey }: ByokPanelProps) {
  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2">
        <KeyRound className="h-4 w-4" />
        <h2 className="text-sm font-semibold">Key của bạn (BYOK — tùy chọn)</h2>
      </div>
      <p className="text-xs text-muted-foreground">
        Key chỉ lưu trong phiên trình duyệt này (sessionStorage) và mất khi
        đóng tab. Key được gửi kèm từng request chat tới server này để gọi
        provider, dùng xong thì thôi — server không lưu, không ghi log key.
        Nhập key để dùng quota của bạn và được miễn giới hạn 30 tin/giờ.
      </p>

      {PROVIDERS.map((p) => (
        <div key={p.id} className="space-y-1">
          <label
            htmlFor={`byok-${p.id}`}
            className="text-xs font-medium text-muted-foreground"
          >
            {p.label}
          </label>
          <div className="flex gap-2">
            <Input
              id={`byok-${p.id}`}
              type="password"
              value={keys[p.id] ?? ""}
              onChange={(e) => onKeyChange(p.id, e.target.value)}
              placeholder={`Nhập ${p.label.toLowerCase()}…`}
              autoComplete="off"
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => onClearKey(p.id)}
              disabled={!keys[p.id]}
              title={`Xóa ${p.label.toLowerCase()} khỏi phiên trình duyệt`}
            >
              <Trash2 className="h-4 w-4" />
              <span className="sr-only">Xóa key</span>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{p.hint}</p>
        </div>
      ))}

      <p className="text-xs text-muted-foreground">
        Ollama chạy local nên không cần key.
      </p>
    </div>
  );
}
