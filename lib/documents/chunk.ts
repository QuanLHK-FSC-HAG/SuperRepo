/**
 * lib/documents/chunk.ts — Chia văn bản thành các chunk ngắn cho RAG.
 *
 * Quy tắc:
 * - Cắt theo đoạn văn trước, rồi theo câu, cuối cùng mới theo từ — KHÔNG
 *   bao giờ cắt giữa một từ (trừ trường hợp một từ đơn dài hơn cả
 *   `maxChars`, khi đó từ đó được giữ nguyên trong một chunk riêng và chunk
 *   đó có thể vượt `maxChars` — thà vượt giới hạn còn hơn cắt đôi từ).
 * - Giới hạn mặc định 4.000 ký tự khớp `SHEET_LIMITS.MAX_CHUNK_CHARS`
 *   (một ô Google Sheets tối đa 50.000 ký tự, chunk + embedding JSON phải
 *   vừa ô — xem lib/db/schema.ts).
 * - Hàm thuần, không phụ thuộc hạ tầng — test ở `chunk.test.ts`.
 */

/** Tách một đoạn dài thành các mảnh vừa `maxChars` bằng cách chia theo từ. */
function splitByWords(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const pieces: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      pieces.push(current);
      current = word;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

/**
 * Tách đệ quy một đoạn văn bản thành các mảnh vừa `maxChars`:
 * đoạn văn -> câu -> từ. Mảnh nào đã vừa thì giữ nguyên.
 */
function splitLong(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];

  // 1. Cắt theo đoạn văn (dòng trống).
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (paragraphs.length > 1) {
    return paragraphs.flatMap((p) => splitLong(p, maxChars));
  }

  // 2. Cắt theo câu (dấu kết thúc câu: . ! ? …).
  const sentences = text
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (sentences.length > 1) {
    const pieces: string[] = [];
    let current = "";
    for (const sentence of sentences) {
      if (!current) {
        current = sentence;
        continue;
      }
      if (current.length + 1 + sentence.length <= maxChars) {
        current += ` ${sentence}`;
      } else {
        pieces.push(current);
        current = sentence;
      }
    }
    if (current) pieces.push(current);
    return pieces.flatMap((p) =>
      p.length > maxChars ? splitByWords(p, maxChars) : [p],
    );
  }

  // 3. Không có ranh giới đoạn/câu: cắt theo từ.
  return splitByWords(text, maxChars);
}

/**
 * Chia văn bản thành các chunk, mỗi chunk tối đa `maxChars` ký tự
 * (mặc định 4.000 — khớp giới hạn ô Google Sheets).
 *
 * - Text rỗng hoặc chỉ khoảng trắng -> `[]`.
 * - Các chunk nối lại bằng "\n\n" giữ nguyên thứ tự và nội dung đoạn văn.
 */
export function chunkText(text: string, maxChars = 4000): string[] {
  if (!Number.isFinite(maxChars) || maxChars <= 0) {
    throw new Error("Giới hạn độ dài chunk (maxChars) phải là số lớn hơn 0.");
  }
  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!normalized) return [];

  const pieces = splitLong(normalized, maxChars);
  const chunks: string[] = [];
  let current = "";
  for (const piece of pieces) {
    if (!current) {
      current = piece;
      continue;
    }
    if (current.length + 2 + piece.length <= maxChars) {
      current += `\n\n${piece}`;
    } else {
      chunks.push(current);
      current = piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
