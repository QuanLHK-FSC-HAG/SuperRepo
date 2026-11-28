/**
 * app/api/coding/analyze/route.ts — Phân tích code bằng LLM (tiếng Việt).
 *
 * POST /api/coding/analyze
 *   { owner, repo, path, branch?, question?, modelId?, byokKey?, suggestFix? }
 *
 * Luồng:
 *  1. Kiểm tra phiên bằng `getServerSession(authOptions)`.
 *  2. Lấy nội dung file qua GitHub client (chỉ đọc, giới hạn 1 MB).
 *  3. Gọi LLM (model free mặc định trong `lib/ai/models.ts`) phân tích bằng
 *     TIẾNG VIỆT: code làm gì, lỗi tiềm ẩn, gợi ý cải thiện.
 *  4. Nếu `suggestFix: true`, yêu cầu LLM trả thêm toàn bộ nội dung file đã
 *     sửa trong một khối code duy nhất — route tách khối đó ra làm
 *     `suggestedCode` để UI hiển thị diff (không tự ghi đè file, không
 *     commit lên GitHub).
 *
 * Key BYOK trong body CHỈ dùng cho request này — không log, không lưu.
 */

import { getServerSession } from "next-auth";
import { generateText } from "ai";

import { authOptions } from "@/lib/auth";
import { getFileContent, GitHubApiError } from "@/lib/github/client";
import { DEFAULT_MODEL_ID, isModelAllowed } from "@/lib/ai/models";
import { getModel } from "@/lib/ai/providers";

export const maxDuration = 60;

/** Giới hạn ký tự file gửi cho LLM (file dài hơn thì cắt + ghi rõ). */
const MAX_ANALYZE_CHARS = 30_000;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

/** Lấy khối code có rào (```) cuối cùng trong câu trả lời — bản file đã sửa. */
function extractLastCodeBlock(text: string): string | null {
  const matches = [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)];
  if (matches.length === 0) return null;
  const code = matches[matches.length - 1][1].trim();
  return code ? code : null;
}

export async function POST(req: Request): Promise<Response> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng phân tích code.",
      "UNAUTHORIZED",
      401,
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Body phải là object JSON.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError("Yêu cầu không hợp lệ (body JSON sai định dạng).", "BAD_REQUEST", 400);
  }

  const owner = typeof body.owner === "string" ? body.owner.trim() : "";
  const repo = typeof body.repo === "string" ? body.repo.trim() : "";
  const path = typeof body.path === "string" ? body.path.trim() : "";
  const branch = typeof body.branch === "string" && body.branch.trim()
    ? body.branch.trim()
    : undefined;
  const question = typeof body.question === "string" ? body.question.trim() : "";
  const suggestFix = body.suggestFix === true;
  const byokKey = typeof body.byokKey === "string" && body.byokKey.trim()
    ? body.byokKey.trim()
    : undefined;
  const modelId = typeof body.modelId === "string" && body.modelId.trim()
    ? body.modelId.trim()
    : DEFAULT_MODEL_ID;

  if (!owner || !repo || !path) {
    return jsonError(
      "Thiếu owner, repo hoặc đường dẫn file cần phân tích.",
      "BAD_REQUEST",
      400,
    );
  }
  if (!isModelAllowed(modelId)) {
    return jsonError(
      `Model "${modelId}" không được phép dùng. Chỉ dùng model miễn phí trong danh sách cấu hình.`,
      "MODEL_NOT_ALLOWED",
      400,
    );
  }

  // 1. Lấy nội dung file qua GitHub (chỉ đọc).
  let file;
  try {
    file = await getFileContent(owner, repo, path, branch);
  } catch (error) {
    if (error instanceof GitHubApiError) {
      return jsonError(error.message, error.code, error.status);
    }
    console.error("[coding/analyze] Lỗi GitHub:", error);
    return jsonError("Đã xảy ra lỗi khi lấy file từ GitHub.", "GITHUB_ERROR", 500);
  }

  // 2. Tạo model — thiếu key thì trả 503 "chưa cấu hình".
  let resolved;
  try {
    resolved = getModel(modelId, byokKey);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/chưa cấu hình key/i.test(message)) {
      return jsonError(
        `${message} Phân tích code cần key AI — nhập key của bạn (BYOK) hoặc cấu hình key trên server khi triển khai.`,
        "NO_API_KEY",
        503,
      );
    }
    return jsonError(message, "MODEL_ERROR", 400);
  }

  // 3. Cắt file quá dài (ghi rõ trong prompt để LLM biết).
  const truncated = file.content.length > MAX_ANALYZE_CHARS;
  const codeForLlm = truncated
    ? file.content.slice(0, MAX_ANALYZE_CHARS)
    : file.content;

  const prompt = [
    "Bạn là một lập trình viên senior đang review code. Trả lời HOÀN TOÀN bằng tiếng Việt.",
    `File cần phân tích: ${owner}/${repo} — ${path} (${file.size} byte).`,
    question ? `Câu hỏi của người dùng: ${question}` : "",
    "Hãy phân tích theo đúng cấu trúc sau, dùng tiêu đề Markdown:",
    "## Code này làm gì",
    "Giải thích ngắn gọn, đúng trọng tâm: mục đích chính của file, các hàm/thành phần quan trọng.",
    "## Lỗi tiềm ẩn và rủi ro",
    "Liệt kê từng lỗi/rủi ro (nếu có): bug logic, trường hợp biên, bảo mật, hiệu năng. Nếu không thấy lỗi thì nói rõ là không thấy lỗi rõ ràng.",
    "## Gợi ý cải thiện",
    "Gợi ý cụ thể, ưu tiên theo mức quan trọng. Chỉ gợi ý những gì chắc chắn, không bịa thêm.",
    suggestFix
      ? "## Bản sửa đề xuất\nSau phần phân tích, xuất TOÀN BỘ nội dung file đã sửa (đầy đủ, không rút gọn) trong MỘT khối code duy nhất có rào ```, ghi rõ ngôn ngữ sau dấu ``` mở đầu. Chỉ sửa những gì cần thiết theo gợi ý ở trên, giữ nguyên phần còn lại."
      : "Không xuất lại toàn bộ code — chỉ phân tích và gợi ý.",
    truncated
      ? `LƯU Ý: file gốc dài hơn giới hạn nên chỉ gửi ${MAX_ANALYZE_CHARS.toLocaleString("vi-VN")} ký tự đầu — phân tích dựa trên phần này và ghi rõ giới hạn đó.`
      : "",
    "---",
    "```",
    codeForLlm,
    "```",
  ]
    .filter(Boolean)
    .join("\n");

  // 4. Gọi LLM phân tích.
  let analysis: string;
  try {
    const result = await generateText({
      model: resolved.model,
      prompt,
      abortSignal: req.signal,
    });
    analysis = result.text?.trim() ?? "";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/429|quota|rate limit|too many requests/i.test(message)) {
      return jsonError(
        "Đã hết lượt miễn phí (nhà cung cấp báo hết quota). Thử lại sau hoặc nhập key của bạn (BYOK) để tiếp tục.",
        "RATE_LIMITED",
        429,
      );
    }
    if (/401|403|invalid.*key|unauthorized|incorrect api key/i.test(message)) {
      return jsonError(
        "Key không hợp lệ hoặc chưa cấu hình. Kiểm tra lại key BYOK của bạn hoặc key trên server.",
        "NO_API_KEY",
        503,
      );
    }
    console.error("[coding/analyze] Lỗi provider:", message);
    return jsonError("Đã xảy ra lỗi khi gọi AI. Thử lại sau ít phút.", "PROVIDER_ERROR", 500);
  }

  if (!analysis) {
    return jsonError("AI không trả về phân tích. Thử lại sau ít phút.", "PROVIDER_ERROR", 500);
  }

  // 5. Tách bản sửa đề xuất (nếu có) để UI hiển thị diff.
  const suggestedCode = suggestFix ? extractLastCodeBlock(analysis) : null;

  return Response.json({
    owner,
    repo,
    path,
    model: modelId,
    truncated,
    analysis,
    suggestedCode,
  });
}
