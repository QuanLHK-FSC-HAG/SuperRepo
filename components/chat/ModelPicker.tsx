/**
 * components/chat/ModelPicker.tsx — Chọn provider/model chat.
 *
 * Chỉ hiện model trong `getAvailableModels()` (mặc định toàn model miễn
 * phí). Server vẫn kiểm tra lại bằng `isModelAllowed` — UI chỉ là lớp
 * hiển thị, không phải nơi quyết định quyền dùng model.
 */

"use client";

import { getAvailableModels } from "@/lib/ai/models";

const PROVIDER_LABEL: Record<string, string> = {
  gemini: "Gemini (Google AI Studio)",
  openrouter: "OpenRouter",
  ollama: "Ollama (chạy local)",
};

interface ModelPickerProps {
  value: string;
  onChange: (modelId: string) => void;
}

export function ModelPicker({ value, onChange }: ModelPickerProps) {
  const models = getAvailableModels();
  const selected = models.find((m) => m.id === value) ?? models[0];

  const groups = new Map<string, typeof models>();
  for (const m of models) {
    const list = groups.get(m.provider) ?? [];
    list.push(m);
    groups.set(m.provider, list);
  }

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor="chat-model"
        className="text-xs font-medium text-muted-foreground"
      >
        Model (chỉ model miễn phí)
      </label>
      <select
        id="chat-model"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full min-w-56 rounded-md border border-input bg-background px-2 text-sm sm:w-80"
      >
        {[...groups.entries()].map(([provider, list]) => (
          <optgroup
            key={provider}
            label={PROVIDER_LABEL[provider] ?? provider}
          >
            {list.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
                {"free" in m && m.free ? " — miễn phí" : ""}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {selected && (
        <p className="max-w-xl text-xs text-muted-foreground">
          {selected.description}
        </p>
      )}
    </div>
  );
}
