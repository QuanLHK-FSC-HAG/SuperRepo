/**
 * app/api/documents/ask/route.ts — Hỏi đáp trên một tài liệu.
 *
 * POST { documentId, question }:
 *  1. Xác thực phiên (401 nếu chưa đăng nhập) + kiểm tra tài liệu thuộc
 *     về người đăng nhập (404 nếu không thấy — không lộ tài liệu người khác).
 *  2. Lấy các chunk của tài liệu từ tab `embeddings`
 *     (nội dung file thật không lưu trong Sheet — xem lib/db/schema.ts —
 *     nên chunk đã nhúng chính là nguồn để hỏi đáp).
 *  3. Tìm chunk liên quan:
 *     - Ưu tiên tìm theo embedding: nhúng câu hỏi bằng `embedText` rồi
 *       `getRag().search(...)`, chỉ giữ chunk của ĐÚNG tài liệu này
 *       (RAG Giai đoạn 1 tìm trên mọi document — phía gọi phải tự lọc,
 *       xem lib/rag/index.ts) và điểm cosine >= 0,3.
 *     - KHÔNG có embedding (chưa cấu hình key) thì FALLBACK tìm theo từ
 *       khóa trong chunk (đếm từ khóa của câu hỏi xuất hiện trong chunk).
 *       Cách này kém chính xác hơn, response ghi rõ `retrieval: "keyword"`.
 *  4. Gọi LLM (model free mặc định `DEFAULT_MODEL_ID`) trả lời TIẾNG VIỆT,
 *     chỉ dựa vào chunk đã tìm được, kèm trích dẫn nguồn (chunk nào,
 *     tài liệu nào). Không tìm thấy nội dung liên quan -> trả lời thành
 *     thật "không tìm thấy trong tài liệu", KHÔNG bịa.
 *
 * GHI CHÚ: hàm tải chunk tài liệu được viết lại ở đây và ở route summarize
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
import { getRag } from "@/lib/rag";
import { embedText } from "@/lib/rag/embed";

export const maxDuration = 60;

/** Ngưỡng cosine tối thiểu để coi một chunk là "liên quan". */
const SIMILARITY_THRESHOLD = 0.3;
const TOP_K = 5;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

export interface Citation {
  /** Số thứ tự chunk trong câu trả lời (dùng trong trích dẫn [chunk N]). */
  chunkIndex: number;
  documentId: string;
  documentTitle: string;
  /** Đoạn trích ngắn từ chunk (tối đa 300 ký tự). */
  excerpt: string;
  /** Điểm liên quan: cosine (tìm bằng embedding) hoặc số từ khóa trùng (tìm bằng từ khóa). */
  score: number;
}

interface ScoredChunk {
  text: string;
  score: number;
}

/** Tải tài liệu + toàn bộ chunk của nó. Trả `null` khi tài liệu không thuộc về user. */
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

/**
 * Fallback khi không có embedding: chấm điểm chunk theo số từ khóa của
 * câu hỏi xuất hiện trong chunk (không phân biệt hoa/thường, bỏ từ ngắn).
 */
function searchByKeyword(
  question: string,
  chunks: string[],
  topK: number,
): ScoredChunk[] {
  const tokens = [
    ...new Set(
      question
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((t) => t.length >= 2),
    ),
  ];
  if (tokens.length === 0) return [];
  const scored: ScoredChunk[] = [];
  for (const chunk of chunks) {
    const lower = chunk.toLowerCase();
    const matched = tokens.filter((t) => lower.includes(t)).length;
    if (matched > 0) scored.push({ text: chunk, score: matched });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export async function POST(req: Request): Promise<Response> {
  const session = await getServerSession(authOptions);
  const userEmail = session?.user?.email;
  if (!session?.user || !userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để hỏi đáp tài liệu.",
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
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!documentId || !question) {
    return jsonError(
      "Thiếu documentId hoặc question.",
      "BAD_REQUEST",
      400,
    );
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
      "Database hiện tại chưa hỗ trợ hỏi đáp tài liệu.",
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
    return Response.json({
      answer:
        "Tài liệu này chưa được lập chỉ mục (không có chunk nào được lưu — có thể lúc tải lên chưa cấu hình key embedding). Hãy tải lại tài liệu sau khi đã cấu hình key embedding rồi hỏi lại.",
      citations: [] as Citation[],
      found: false,
      retrieval: "none",
      model: DEFAULT_MODEL_ID,
    });
  }

  // 1. Tìm chunk liên quan: embedding trước, từ khóa fallback sau.
  let selected: ScoredChunk[] = [];
  let retrieval: "embedding" | "keyword" | "none" = "none";
  let queryEmbedding: number[] | null = null;
  try {
    queryEmbedding = await embedText(question);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi khi tạo embedding cho câu hỏi.";
    return jsonError(message, "EMBED_ERROR", 500);
  }

  if (queryEmbedding) {
    const rag = getRag();
    if (rag) {
      const results = await rag.search(queryEmbedding, TOP_K);
      selected = results
        .filter(
          (r) =>
            r.chunk.documentId === documentId &&
            r.score >= SIMILARITY_THRESHOLD,
        )
        .map((r) => ({ text: r.chunk.text, score: r.score }));
      if (selected.length > 0) retrieval = "embedding";
    }
  }
  if (selected.length === 0) {
    // Không có embedding (chưa cấu hình key) hoặc vector không tìm được
    // chunk đủ liên quan -> thử tìm theo từ khóa.
    selected = searchByKeyword(question, chunks, TOP_K);
    if (selected.length > 0) retrieval = "keyword";
  }

  if (selected.length === 0) {
    return Response.json({
      answer:
        "Không tìm thấy nội dung liên quan trong tài liệu này. Hãy thử hỏi theo cách khác hoặc kiểm tra lại tài liệu đã chọn.",
      citations: [] as Citation[],
      found: false,
      retrieval,
      model: DEFAULT_MODEL_ID,
    });
  }

  const context = selected
    .map((c, i) => `[Chunk ${i + 1}]\n${c.text}`)
    .join("\n\n");
  const citations: Citation[] = selected.map((c, i) => ({
    chunkIndex: i + 1,
    documentId: document.id,
    documentTitle: document.title,
    excerpt: c.text.slice(0, 300),
    score: c.score,
  }));

  // 2. Gọi LLM trả lời bằng tiếng Việt, chỉ dựa vào ngữ cảnh đã tìm được.
  let resolved;
  try {
    resolved = getModel(DEFAULT_MODEL_ID);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Chưa cấu hình key AI.";
    return jsonError(message, "AI_NOT_CONFIGURED", 503);
  }

  const prompt = `Bạn là trợ lý đọc tài liệu. Trả lời câu hỏi dưới đây BẰNG TIẾNG VIỆT, CHỈ dựa vào các đoạn trích từ tài liệu. Ghi rõ nguồn trích dẫn theo dạng [chunk N] sau mỗi ý lấy từ tài liệu (N là số thứ tự đoạn trích). Nếu các đoạn trích không chứa thông tin để trả lời thì nói rõ "không tìm thấy trong tài liệu", không bịa thêm thông tin ngoài tài liệu.

Tài liệu: "${document.title}"
${retrieval === "keyword" ? "LƯU Ý: các đoạn trích được tìm bằng từ khóa (chưa có embedding) nên có thể kém chính xác." : ""}

Các đoạn trích:
${context}

Câu hỏi: ${question}

Trả lời:`;
  let answer: string;
  try {
    const result = await generateText({
      model: resolved.model,
      prompt,
    });
    answer = result.text.trim();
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
    console.error("[documents/ask] Lỗi provider:", message);
    return jsonError(
      "Đã xảy ra lỗi khi gọi AI. Thử lại sau ít phút.",
      "PROVIDER_ERROR",
      500,
    );
  }

  if (!answer) {
    answer = "Không tìm thấy nội dung liên quan trong tài liệu này.";
  }

  return Response.json({
    answer,
    citations,
    found: true,
    retrieval,
    model: DEFAULT_MODEL_ID,
  });
}
