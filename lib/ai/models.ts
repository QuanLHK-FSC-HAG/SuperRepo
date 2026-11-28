/**
 * lib/ai/models.ts — Cấu hình model AI MIỄN PHÍ cho SuperRepo.
 *
 * Đây là FILE CẤU HÌNH DUY NHẤT chứa danh sách model + endpoint của provider.
 * Không hard-code tên model, endpoint hay key ở bất kỳ file nào khác.
 *
 * Nguyên tắc (quyết định của thầy, Giai đoạn 1):
 * - Chỉ dùng model miễn phí (free tier / `:free` / chạy local).
 * - Mặc định KHÔNG fallback sang model trả phí. Muốn cho phép phải bật
 *   `ALLOW_PAID_MODEL_FALLBACK=true` và khai thêm model vào `PAID_MODELS` dưới đây.
 * - SuperRepo là repo khung mẫu (template): cấu hình chi tiết chỉ thực hiện
 *   khi triển khai. File này KHÔNG đọc key nào, KHÔNG yêu cầu biến môi trường
 *   nào để build — thiếu key thì route chat trả lỗi "chưa cấu hình" lúc request.
 *
 * GHI CHÚ về tên model (kiểm tra ngày 27/11/2026):
 * - `gemini-2.5-flash` / `gemini-2.5-flash-lite`: còn trong free tier của
 *   Google AI Studio (không cần thẻ). Google đang hạn chế dần truy cập dòng 2.5
 *   cho dự án mới chưa từng dùng — nếu báo model không khả dụng, hãy kiểm tra
 *   model Flash hiện hành trong AI Studio rồi cập nhật file này.
 * - OpenRouter `:free`: danh sách xoay vòng theo tháng, kiểm tra lại tại
 *   https://openrouter.ai/models nếu gặp lỗi. `openrouter/free` là router tự
 *   chọn một model miễn phí đang khả dụng nên bền hơn từng model cụ thể.
 * - Một số host free có thể dùng prompt để train model — không đưa dữ liệu
 *   nhạy cảm (điểm số, thông tin học sinh) qua model free.
 */

/** Định danh provider mà SuperRepo hỗ trợ ở Giai đoạn 1. */
export type ProviderId = "gemini" | "openrouter" | "ollama";

/** Một model miễn phí có thể chọn trong giao diện chat. */
export interface FreeModelOption {
  id: string;
  label: string;
  provider: ProviderId;
  /** Model ID gửi lên provider (vd: `gemini-2.5-flash`). */
  model: string;
  description: string;
  free: true;
}

/**
 * Một model TRẢ PHÍ (chỉ dùng khi đã bật `ALLOW_PAID_MODEL_FALLBACK`).
 * Mặc định danh sách này RỖNG — người triển khai tự khai thêm khi cần.
 */
export interface PaidModelOption {
  id: string;
  label: string;
  provider: ProviderId;
  model: string;
  description: string;
}

/**
 * Endpoint của provider — tập trung tại đây theo định hướng "repo khung mẫu":
 * không gắn cứng endpoint ở file nào khác (xem `lib/ai/providers.ts`).
 * Riêng Ollama có thể đổi bằng biến môi trường `OLLAMA_BASE_URL` lúc chạy.
 */
export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434/v1";

/** Danh sách model miễn phí mặc định. */
export const FREE_MODELS: FreeModelOption[] = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    provider: "gemini",
    model: "gemini-2.5-flash",
    description:
      "Model mặc định — nhanh, free tier Google AI Studio (không cần thẻ tín dụng).",
    free: true,
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash-Lite",
    provider: "gemini",
    model: "gemini-2.5-flash-lite",
    description:
      "Bản nhẹ, nhanh nhất của dòng 2.5, free tier. GHI CHÚ: Google đang hạn chế dần dòng 2.5 cho dự án mới — nếu báo không khả dụng, xem model Flash hiện hành trong AI Studio.",
    free: true,
  },
  {
    id: "openrouter-free",
    label: "OpenRouter Free (tự chọn)",
    provider: "openrouter",
    model: "openrouter/free",
    description:
      "Router tự chọn một model miễn phí đang khả dụng trên OpenRouter. Giới hạn 20 yêu cầu/phút, 50 yêu cầu/ngày (1.000/ngày sau khi nạp $10 credit).",
    free: true,
  },
  {
    id: "openrouter-nemotron-3.5-lightning-free",
    label: "Nemotron 3.5 Lightning (OpenRouter :free)",
    provider: "openrouter",
    model: "nvidia/nemotron-3.5-lightning:free",
    description:
      "Model :free, context 1 triệu token. GHI CHÚ: danh sách :free xoay vòng theo tháng — kiểm tra lại tại openrouter.ai/models nếu gặp lỗi; host free này có thể dùng prompt để train.",
    free: true,
  },
  {
    id: "ollama-llama3.1",
    label: "Llama 3.1 (Ollama local)",
    provider: "ollama",
    model: "llama3.1",
    description:
      "Chạy hoàn toàn trên máy local qua Ollama — miễn phí, không cần key. Cần chạy `ollama pull llama3.1` và `ollama serve` trước; không dùng được trên Vercel.",
    free: true,
  },
];

/**
 * Model trả phí — MẶC ĐỊNH RỖNG. Chỉ khai thêm model tại đây khi người triển
 * khai đã bật `ALLOW_PAID_MODEL_FALLBACK=true`. Không bao giờ thêm model trả
 * phí vào `FREE_MODELS`.
 */
export const PAID_MODELS: PaidModelOption[] = [];

/**
 * Có cho phép fallback sang model trả phí không. Chỉ là cờ boolean — đọc biến
 * môi trường nhưng KHÔNG yêu cầu biến này phải tồn tại để build (thiếu thì
 * mặc định `false` = chỉ dùng model miễn phí).
 */
export const ALLOW_PAID_FALLBACK =
  process.env.ALLOW_PAID_MODEL_FALLBACK === "true";

/** Model mặc định khi người dùng chưa chọn. */
export const DEFAULT_MODEL_ID = FREE_MODELS[0].id;

/**
 * Danh sách model được phép dùng: luôn gồm model miễn phí; model trả phí chỉ
 * thêm vào khi `ALLOW_PAID_FALLBACK` bật và đã khai trong `PAID_MODELS`.
 */
export function getAvailableModels(): Array<
  FreeModelOption | PaidModelOption
> {
  return ALLOW_PAID_FALLBACK
    ? [...FREE_MODELS, ...PAID_MODELS]
    : [...FREE_MODELS];
}

/** Model có được phép dùng không (server là nơi quyết định cuối cùng). */
export function isModelAllowed(modelId: string): boolean {
  return getAvailableModels().some((m) => m.id === modelId);
}

/** Tìm option của một model trong danh sách đang được phép. */
export function findAllowedModel(
  modelId: string,
): FreeModelOption | PaidModelOption | undefined {
  return getAvailableModels().find((m) => m.id === modelId);
}
