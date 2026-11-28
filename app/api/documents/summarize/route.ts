/**
 * app/api/documents/summarize/route.ts — Tóm tắt một tài liệu bằng LLM.
 *
 * POST { documentId }:
 *  1. Xác thực phiên (401) + kiểm tra tài liệu thuộc về người đăng nhập (404).
 *  2. Lấy các chunk của tài liệu từ tab `embeddings` (nội dung file thật
 *     không lưu trong Sheet — xem lib/db/schema.ts).
 *     Chưa có chunk nào (lúc tải lên chưa cấu hình embedding) -> 409,
 *     báo thành thật để người dùng tải lại tài liệu.
 *  3. Gộp chunk thành ngữ cảnh tối đa 30.000 ký tự (ghi rõ `truncated`
 *     khi tài liệu dài hơn) rồi gọi LLM (model free mặc định
 *     `DEFAULT_MODEL_ID`) tóm tắt TIẾNG VIỆT.
 *  4. Trả bản tóm tắt — nút "Lưu lên Drive" nằm ở client (AskPanel):
 *     client gọi API Drive của nhóm Drive (`POST /api/drive/upload`);
 *     nếu Drive chưa kết nối thì nút hiển thị "chưa kết nối Drive".
 *
 * GHI CHÚ: hàm tải chunk tài liệu được viết lại ở đây và ở route ask
 * (trùng lặp có chủ ý) vì Giai đoạn 3 chỉ được chạm các file trong danh
 * sách — không thêm file helper dùng chung ngoài danh sách đó.
 */

import { getServerSession } from "next-auth";
import { generateText } from "ai";

import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { SheetsDbAdapter } from "@/lib/db/sheets";
import type { DocumentRecord } from "@/lib/db/types";
import { DEFAULT_MODEL_ID } from "@/lib/ai/models";
import { getModel } from "@/lib/ai/providers";

export const maxDuration = 60;

/** Ngữ cảnh tối đa đưa vào LLM khi tóm tắt (giữ trong giới hạn context free tier). */
const MAX_SUMMARY_CHARS = 30_000;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

async function loadDocumentChunks(
  db: SheetsDbAdapter,
  userEmail: string,
  documentId: string,
): Promise<{ document: DocumentRecord; chunks: string[] } | null> {
  const documents = await db.listDocuments(userEmail);
  const document = documents.find((d) => d.id === documentId);
  if (!document) return null;
  const embeddings = await db.listEmbeddings();
  const chunks = embeddings
    .filter((e) => e.documentId === documentId)
    .map((e) => e.chunkText)
    .filter((t) => t.trim().length > 0);
  return { document, chunks };
}

export async function POST(req: Request): Promise<Response> {
  const session = await getServerSession(authOptions);
  const userEmail = session?.user?.email;
  if (!session?.user || !userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để tóm tắt tài liệu.",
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

  const documentId = typeof body.documentId === "string" ? body.documentId : "";
  if (!documentId) {
    return jsonError("Thiếu documentId.", "BAD_REQUEST", 400);
  }

  const db = getDb();
  if (!db) {
    return jsonError(
      "Database chưa cấu hình. Xem docs/database-sheets.md.",
      "DB_NOT_CONFIGURED",
      503,
    );
  }
  if (!(db instanceof SheetsDbAdapter)) {
    return jsonError(
      "Database hiện tại chưa hỗ trợ tóm tắt tài liệu.",
      "DB_NOT_SUPPORTED",
      503,
    );
  }

  let loaded: { document: DocumentRecord; chunks: string[] } | null;
  try {
    loaded = await loadDocumentChunks(db, userEmail, documentId);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi khi đọc tài liệu.";
    return jsonError(message, "DB_ERROR", 500);
  }
  if (!loaded) {
    return jsonError(
      "Không tìm thấy tài liệu này (hoặc tài liệu không thuộc về bạn).",
      "NOT_FOUND",
      404,
    );
  }
  const { document, chunks } = loaded;

  if (chunks.length === 0) {
    return jsonError(
      "Tài liệu này chưa được lập chỉ mục (không có chunk nào được lưu — có thể lúc tải lên chưa cấu hình key embedding). Hãy tải lại tài liệu sau khi đã cấu hình key embedding rồi tóm tắt lại.",
      "NOT_INDEXED",
      409,
    );
  }

  // Gộp chunk thành ngữ cảnh, cắt ở 30.000 ký tự nếu tài liệu quá dài.
  let context = "";
  let chunksUsed = 0;
  for (const chunk of chunks) {
    const next = context ? `${context}\n\n${chunk}` : chunk;
    if (next.length > MAX_SUMMARY_CHARS) break;
    context = next;
    chunksUsed++;
  }
  const truncated = chunksUsed < chunks.length;

  let resolved;
  try {
    resolved = getModel(DEFAULT_MODEL_ID);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Chưa cấu hình key AI.";
    return jsonError(message, "AI_NOT_CONFIGURED", 503);
  }

  const prompt = `Bạn là trợ lý tóm tắt tài liệu. Hãy tóm tắt tài liệu dưới đây BẰNG TIẾNG VIỆT, ngắn gọn nhưng đầy đủ ý chính, trình bày bằng gạch đầu dòng. Giữ nguyên số liệu, tên riêng và thuật ngữ quan trọng. Không bịa thêm thông tin ngoài tài liệu.${truncated ? " (LƯU Ý: chỉ tóm tắt phần đầu của tài liệu vì tài liệu quá dài.)" : ""}

Tài liệu: "${document.title}"

Nội dung:
${context}

Bản tóm tắt:`;
  let summary: string;
  try {
    const result = await generateText({
      model: resolved.model,
      prompt,
    });
    summary = result.text.trim();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);
    if (/429|quota|rate limit|RESOURCE_EXHAUSTED/i.test(message)) {
      return jsonError(
        "Đã hết lượt miễn phí (nhà cung cấp báo hết quota). Thử lại sau hoặc nhập key của bạn (BYOK) để tiếp tục.",
        "RATE_LIMITED",
        429,
      );
    }
    console.error("[documents/summarize] Lỗi provider:", message);
    return jsonError(
      "Đã xảy ra lỗi khi gọi AI. Thử lại sau ít phút.",
      "PROVIDER_ERROR",
      500,
    );
  }

  if (!summary) {
    return jsonError(
      "AI không trả về bản tóm tắt. Thử lại sau ít phút.",
      "PROVIDER_ERROR",
      500,
    );
  }

  return Response.json({
    summary,
    documentId: document.id,
    title: document.title,
    chunksUsed,
    totalChunks: chunks.length,
    truncated,
    model: DEFAULT_MODEL_ID,
  });
}
