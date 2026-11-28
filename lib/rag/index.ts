/**
 * RAG nhẹ Giai đoạn 1 — tìm kiếm tương tự trên Google Sheets.
 *
 * Cách hoạt động:
 * 1. `indexDocument`: lưu từng chunk (văn bản + vector embedding dạng JSON)
 *    vào tab `embeddings` qua `SheetsDbAdapter`. Chunk chưa có embedding
 *    thì bỏ qua — không có vector thì không tìm được.
 * 2. `search`: đọc TOÀN BỘ tab `embeddings`, tính cosine similarity với
 *    vector câu hỏi phía server, trả về top-K chunk liên quan nhất.
 *
 * GIỚI HẠN ĐÃ BIẾT (ghi rõ để Giai đoạn 3 thay bằng RAG đầy đủ):
 * - Không có index vector (không pgvector): mỗi lần tìm đều đọc hết tab
 *   embeddings nên càng nhiều chunk càng chậm. Ngưỡng thực tế: vài nghìn
 *   chunk vẫn chạy được; vượt ~10.000 dòng thì nên chuyển sang vector DB.
 * - Không có lọc theo document trước khi tính điểm: `search` tìm trên mọi
 *   document của mọi user — phía gọi phải tự kiểm tra quyền xem document
 *   trước khi đưa chunk vào prompt.
 * - Không tự chia chunk hay tự tạo embedding: phía gọi phải chia văn bản
 *   thành chunk ngắn (<= `SHEET_LIMITS.MAX_CHUNK_CHARS`) và gọi `embedText`
 *   (xem `lib/rag/embed.ts`) để lấy vector trước khi index.
 * - Index lại cùng một document sẽ thay thế toàn bộ embedding cũ của nó
 *   (không tạo trùng lặp).
 */

import type { AdapterConfig } from '@/lib/adapters/types';
import { getDb } from '@/lib/db';
import { SheetsDbAdapter, parseEmbeddingJson } from '@/lib/db/sheets';
import type { EmbeddingStore } from '@/lib/db/sheets';
import type { DbAdapter } from '@/lib/db/types';
import { cosineSimilarity } from './cosine';

export interface RagChunk {
  id: string;
  documentId: string;
  text: string;
}

export interface RagSearchResult {
  chunk: RagChunk;
  /** Điểm tương tự cosine trong [-1, 1]; càng gần 1 càng liên quan. */
  score: number;
}

export interface RagAdapter {
  getStatus(): AdapterConfig;
  /**
   * Lưu các chunk của một document. Chunk không kèm `embedding` sẽ bị bỏ
   * qua. Index lại cùng document sẽ thay thế embedding cũ của document đó.
   */
  indexDocument(
    documentId: string,
    chunks: Array<{ text: string; embedding?: number[] }>,
  ): Promise<void>;
  /** Tìm top-K chunk giống với vector câu hỏi nhất (mặc định top 5). */
  search(
    queryEmbedding: number[],
    topK?: number,
  ): Promise<RagSearchResult[]>;
}

export class SheetsRagAdapter implements RagAdapter {
  private readonly store: DbAdapter & EmbeddingStore;

  constructor(db: DbAdapter & EmbeddingStore) {
    this.store = db;
  }

  getStatus(): AdapterConfig {
    const dbStatus = this.store.getStatus();
    if (dbStatus.status !== 'configured') {
      return {
        status: 'not-configured',
        reason:
          'RAG chưa cấu hình vì database Google Sheets chưa cấu hình. Xem docs/database-sheets.md.',
        docsUrl: '/docs/database-sheets.md',
      };
    }
    return {
      status: 'configured',
      reason:
        'RAG nhẹ trên Google Sheets đã sẵn sàng (đọc toàn bộ tab embeddings rồi tính cosine phía server — không có index vector, xem lib/rag/index.ts).',
      docsUrl: '/docs/database-sheets.md',
    };
  }

  async indexDocument(
    documentId: string,
    chunks: Array<{ text: string; embedding?: number[] }>,
  ): Promise<void> {
    const withEmbedding = chunks.filter(
      (c): c is { text: string; embedding: number[] } =>
        Array.isArray(c.embedding) && c.embedding.length > 0,
    );
    await this.store.replaceEmbeddingsForDocument(
      documentId,
      withEmbedding.map((c) => ({
        chunkText: c.text,
        embeddingJson: JSON.stringify(c.embedding),
      })),
    );
  }

  async search(
    queryEmbedding: number[],
    topK = 5,
  ): Promise<RagSearchResult[]> {
    if (queryEmbedding.length === 0 || topK <= 0) return [];
    const records = await this.store.listEmbeddings();
    const scored: RagSearchResult[] = [];
    for (const record of records) {
      const embedding = parseEmbeddingJson(record.embeddingJson);
      // Bỏ qua dòng embedding hỏng hoặc khác số chiều với vector câu hỏi.
      if (!embedding || embedding.length !== queryEmbedding.length) continue;
      scored.push({
        chunk: {
          id: record.id,
          documentId: record.documentId,
          text: record.chunkText,
        },
        score: cosineSimilarity(queryEmbedding, embedding),
      });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }
}

/**
 * Lấy RAG adapter đã nối sẵn với database. Trả `null` khi database chưa
 * cấu hình — phía gọi hiển thị "chưa cấu hình" thay vì crash.
 */
export function getRag(): RagAdapter | null {
  const db = getDb();
  if (!db || !(db instanceof SheetsDbAdapter)) return null;
  return new SheetsRagAdapter(db);
}
