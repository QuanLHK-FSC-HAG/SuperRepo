/**
 * lib/ai/providers.ts — Registry tạo model theo provider.
 *
 * Quy tắc an toàn key (quyết định của thầy):
 * - Key BYOK của người dùng CHỈ đi theo từng request (`byokKey`), dùng xong
 *   thì thôi — KHÔNG log, KHÔNG lưu, KHÔNG cache provider theo key.
 * - Key chung của server (nếu có) chỉ đọc từ biến môi trường LÚC REQUEST
 *   (trong `getModel`), KHÔNG đọc lúc import/build. Thiếu key thì throw lỗi
 *   tiếng Việt rõ ràng để route trả 503 "chưa cấu hình" thay vì crash.
 * - Endpoint lấy từ `lib/ai/models.ts` (file cấu hình duy nhất), không gắn
 *   cứng endpoint ở đây — trừ `OLLAMA_BASE_URL` (env, đọc lúc request).
 */

import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

import {
  DEFAULT_OLLAMA_BASE_URL,
  OPENROUTER_BASE_URL,
  findAllowedModel,
  type ProviderId,
} from "./models";

export interface ResolvedModel {
  model: LanguageModel;
  provider: ProviderId;
  modelId: string;
  /** `true` khi request này dùng key BYOK của người dùng (được miễn rate limit). */
  isByok: boolean;
}

/**
 * Tạo model cho một `modelId` đã được phép (xem `isModelAllowed`).
 *
 * @param modelId - id trong `FREE_MODELS` / `PAID_MODELS` (vd: `gemini-2.5-flash`).
 * @param byokKey - key BYOK của người dùng cho request này (có thể undefined).
 *   Chỉ dùng trong request này, không lưu lại.
 * @throws Error tiếng Việt khi model không được phép hoặc thiếu key.
 */
export function getModel(modelId: string, byokKey?: string): ResolvedModel {
  const option = findAllowedModel(modelId);
  if (!option) {
    throw new Error(
      `Model "${modelId}" không được hỗ trợ hoặc chưa được phép dùng. Chỉ dùng model miễn phí trong danh sách cấu hình.`,
    );
  }

  // Key BYOK (nếu có) luôn ưu tiên hơn key chung của server.
  const byok = byokKey?.trim() ? byokKey.trim() : undefined;

  switch (option.provider) {
    case "gemini": {
      // Đọc lúc request — build không cần key này.
      const apiKey =
        byok ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ?? "";
      if (!apiKey) {
        throw new Error(
          "Chưa cấu hình key Gemini. Nhập key của bạn (BYOK) hoặc cấu hình GOOGLE_GENERATIVE_AI_API_KEY trên server.",
        );
      }
      return {
        model: createGoogleGenerativeAI({ apiKey })(option.model),
        provider: "gemini",
        modelId,
        isByok: Boolean(byok),
      };
    }

    case "openrouter": {
      // Đọc lúc request — build không cần key này.
      const apiKey =
        byok ?? process.env.OPENROUTER_API_KEY?.trim() ?? "";
      if (!apiKey) {
        throw new Error(
          "Chưa cấu hình key OpenRouter. Nhập key của bạn (BYOK) hoặc cấu hình OPENROUTER_API_KEY trên server.",
        );
      }
      const provider = createOpenAICompatible({
        name: "openrouter",
        apiKey,
        baseURL: OPENROUTER_BASE_URL,
      });
      return {
        model: provider(option.model),
        provider: "openrouter",
        modelId,
        isByok: Boolean(byok),
      };
    }

    case "ollama": {
      // Ollama chạy local, không cần key thật. SDK vẫn yêu cầu một apiKey
      // khác rỗng (nếu để trống SDK sẽ đọc OPENAI_API_KEY rồi lỗi) nên
      // truyền giá trị giả "ollama" — không phải key thật, không cần giữ kín.
      const baseURL =
        process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_OLLAMA_BASE_URL;
      const provider = createOpenAICompatible({
        name: "ollama",
        apiKey: "ollama",
        baseURL,
      });
      return {
        model: provider(option.model),
        provider: "ollama",
        modelId,
        isByok: false,
      };
    }
  }
}
