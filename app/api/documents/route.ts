/**
 * app/api/documents/route.ts — Lưu + liệt kê tài liệu.
 *
 * POST { title, source, text } — `text` ĐÃ được trích phía trình duyệt
 * (lib/documents/extract.client.ts), server chỉ lưu metadata + lập chỉ mục:
 *  1. Xác thực phiên (401 nếu chưa đăng nhập).
 *  2. `getDb()` trả `null` -> 503 "chưa cấu hình database".
 *  3. Lưu `DocumentRecord` vào tab `documents` của Google Sheets.
 *     (DbAdapter chưa có `createDocument` nên dùng API công khai của
 *     `SheetsDbAdapter`: `appendTabRows` + `documentToRow` — chỉ ĐỌC
 *     lib/db, không sửa lib/db.)
 *  4. Chia `text` thành chunk (`chunkText`, tối đa 4.000 ký tự/chunk) rồi
 *     nhúng từng chunk bằng `embedText` (Gemini text-embedding-004, free).
 *     Chưa có key embedding -> `embedText` trả `null`: vẫn lưu tài liệu
 *     nhưng chunk KHÔNG có embedding, ghi rõ trong response
 *     (`embeddedCount: 0` + `embeddingNote`) — hỏi đáp/tóm tắt sau đó
 *     sẽ báo thành thật là tài liệu chưa được lập chỉ mục.
 *  5. Lưu embedding qua `getRag().indexDocument(...)`.
 *
 * GET — liệt kê tài liệu của người đăng nhập + trạng thái các adapter
 * (embedding, MarkItDown) để UI hiển thị "chưa cấu hình" khi cần.
 */

import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  documentToRow,
  generateId,
  SheetsDbAdapter,
} from "@/lib/db/sheets";
import type { DocumentRecord } from "@/lib/db/types";
import { getMarkItDownStatus } from "@/lib/adapters/documents/markitdown";
import { chunkText } from "@/lib/documents/chunk";
import { getRag } from "@/lib/rag";
import { embedText, getEmbedStatus } from "@/lib/rag/embed";

export const maxDuration = 60;

/** Text tối đa nhận trong một lần lưu (125 chunk x 4.000 ký tự). */
const MAX_TEXT_CHARS = 500_000;
/** Số chunk tối đa đem đi nhúng trong một lần lưu (giữ quota free tier). */
const MAX_EMBED_CHUNKS = 100;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

async function requireUserEmail(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.email ?? null;
}

export async function GET(): Promise<Response> {
  const userEmail = await requireUserEmail();
  if (!userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để xem tài liệu.",
      "UNAUTHORIZED",
      401,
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
  try {
    const documents = await db.listDocuments(userEmail);
    return Response.json({
      documents,
      embeddingConfigured: getEmbedStatus() === "configured",
      markitdown: getMarkItDownStatus(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi khi đọc danh sách tài liệu.";
    return jsonError(message, "DB_ERROR", 500);
  }
}

export async function POST(req: Request): Promise<Response> {
  const userEmail = await requireUserEmail();
  if (!userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để lưu tài liệu.",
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

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const source = typeof body.source === "string" ? body.source.trim() : "";
  const text = typeof body.text === "string" ? body.text : "";
  if (!title) {
    return jsonError("Thiếu tiêu đề tài liệu (title).", "BAD_REQUEST", 400);
  }
  if (!text.trim()) {
    return jsonError(
      "Nội dung tài liệu (text) rỗng. Hãy trích xuất text từ file phía trình duyệt trước khi gửi lên.",
      "BAD_REQUEST",
      400,
    );
  }
  if (text.length > MAX_TEXT_CHARS) {
    return jsonError(
      `Nội dung tài liệu dài ${text.length.toLocaleString("vi-VN")} ký tự, vượt giới hạn ${MAX_TEXT_CHARS.toLocaleString("vi-VN")} ký tự cho một lần lưu. Hãy chia nhỏ tài liệu rồi thử lại.`,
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
      "Database hiện tại chưa hỗ trợ lưu tài liệu.",
      "DB_NOT_SUPPORTED",
      503,
    );
  }

  const now = new Date().toISOString();
  const document: DocumentRecord = {
    id: generateId(),
    userId: userEmail,
    title,
    source: source || title,
    createdAt: now,
  };

  try {
    await db.appendTabRows("documents", [documentToRow(document)]);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi khi lưu tài liệu.";
    return jsonError(message, "DB_ERROR", 500);
  }

  // Chia chunk + nhúng embedding (tối đa MAX_EMBED_CHUNKS chunk/lần lưu).
  const chunks = chunkText(text);
  const chunksToEmbed = chunks.slice(0, MAX_EMBED_CHUNKS);
  const withEmbedding: Array<{ text: string; embedding: number[] }> = [];
  let embeddingNote = "";
  for (const chunk of chunksToEmbed) {
    let embedding: number[] | null;
    try {
      embedding = await embedText(chunk);
    } catch (error) {
      // Lỗi API embedding (hết quota, key sai...): dừng nhúng, giữ lại
      // những chunk đã nhúng được, báo rõ lý do cho người dùng.
      embeddingNote =
        error instanceof Error
          ? error.message
          : "Lỗi khi tạo embedding, đã dừng nhúng các chunk còn lại.";
      break;
    }
    if (!embedding) {
      // Chưa có key embedding -> không giả embedding, dừng tại đây.
      embeddingNote =
        "Chưa cấu hình key embedding (GOOGLE_GENERATIVE_AI_API_KEY) nên các chunk được lưu mà không có embedding — hỏi đáp theo tài liệu này sẽ dùng tìm theo từ khóa, kém chính xác hơn tìm theo ngữ nghĩa.";
      break;
    }
    withEmbedding.push({ text: chunk, embedding });
  }

  if (withEmbedding.length > 0) {
    const rag = getRag();
    if (rag) {
      try {
        await rag.indexDocument(document.id, withEmbedding);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Lỗi khi lưu embedding.";
        return Response.json(
          {
            document,
            chunkCount: chunks.length,
            embeddedCount: 0,
            embeddingConfigured: false,
            embeddingNote: `Đã lưu tài liệu nhưng lưu embedding thất bại: ${message}`,
            truncatedChunks: chunks.length > MAX_EMBED_CHUNKS,
          },
          { status: 201 },
        );
      }
    }
  }

  return Response.json(
    {
      document,
      chunkCount: chunks.length,
      embeddedCount: withEmbedding.length,
      embeddingConfigured: withEmbedding.length > 0,
      embeddingNote,
      truncatedChunks: chunks.length > MAX_EMBED_CHUNKS,
    },
    { status: 201 },
  );
}
