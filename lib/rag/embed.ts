/**
 * Tạo vector embedding cho văn bản bằng Gemini `text-embedding-004` (free tier).
 *
 * Dùng AI SDK: `embed()` từ gói `ai` + provider Google từ `@ai-sdk/google`.
 * Model lấy từ `GOOGLE_GENERATIVE_AI_API_KEY` (API key Google AI Studio).
 *
 * Quy tắc quan trọng:
 * - KHÔNG có key thì trả `null` + trạng thái `not-configured` — KHÔNG bao
 *   giờ giả embedding (vector ngẫu nhiên / toàn 0) vì sẽ cho kết quả RAG sai.
 * - Lỗi từ API (hết quota 429, key sai...) thì ném lỗi tiếng Việt để phía
 *   gọi báo rõ cho người dùng, không giấu thành `null`.
 * - `text-embedding-004` cho vector 768 chiều, khớp với
 *   `SHEET_LIMITS.EMBEDDING_DIMENSIONS`.
 */

import { embed } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

/** Model embedding mặc định (Gemini free tier). */
export const EMBEDDING_MODEL = 'text-embedding-004';

/** Số chiều vector của `EMBEDDING_MODEL`. */
export const EMBEDDING_DIMENSIONS = 768;

export type EmbedStatus = 'configured' | 'not-configured';

/** Embedding đã cấu hình hay chưa (chỉ kiểm tra có key hay không). */
export function getEmbedStatus(): EmbedStatus {
  return process.env.GOOGLE_GENERATIVE_AI_API_KEY ? 'configured' : 'not-configured';
}

/**
 * Nhúng một đoạn văn bản thành vector số.
 * - Trả `null` khi chưa có `GOOGLE_GENERATIVE_AI_API_KEY` hoặc text rỗng.
 * - Ném lỗi tiếng Việt khi gọi API Gemini thất bại (key sai, hết quota...).
 */
export async function embedText(text: string): Promise<number[] | null> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) return null;
  if (!text.trim()) return null;

  const google = createGoogleGenerativeAI({ apiKey });
  try {
    const { embedding } = await embed({
      model: google.textEmbeddingModel(EMBEDDING_MODEL),
      value: text,
    });
    return embedding;
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    if (/429|quota|RESOURCE_EXHAUSTED/i.test(raw)) {
      throw new Error(
        `Lỗi embedding Gemini: đã hết quota free tier của ${EMBEDDING_MODEL} (429). Thử lại sau hoặc dùng key khác.`,
      );
    }
    if (/401|403|API key|API_KEY_INVALID/i.test(raw)) {
      throw new Error(
        'Lỗi embedding Gemini: API key không hợp lệ. Kiểm tra lại GOOGLE_GENERATIVE_AI_API_KEY.',
      );
    }
    throw new Error(`Lỗi embedding Gemini: ${raw}`);
  }
}
