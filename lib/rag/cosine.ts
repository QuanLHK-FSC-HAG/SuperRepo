/**
 * Toán tương tự cosine — hàm thuần, không phụ thuộc hạ tầng.
 *
 * Dùng cho RAG nhẹ Giai đoạn 1: vector embedding của câu hỏi được so với
 * vector của từng chunk đã lưu trong tab `embeddings`, chunk nào có cosine
 * cao nhất thì liên quan nhất.
 *
 * Quy ước khi đầu vào không hợp lệ (độ dài khác nhau, vector rỗng, vector
 * toàn 0): trả `0` (không tương tự) thay vì ném lỗi — RAG chỉ cần bỏ qua
 * chunk đó, không được crash cả lần tìm kiếm vì một dòng dữ liệu hỏng.
 */

/** Cosine similarity của hai vector, kết quả trong [-1, 1] (đã kẹp). */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  const score = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  // Kẹp về [-1, 1] và "snap" các giá trị sát ±1 do sai số float
  // (vd: vector giống hệt nhau phải ra đúng 1, không phải 0.9999999999999998).
  if (score >= 1 - 1e-12) return 1;
  if (score <= -1 + 1e-12) return -1;
  return score;
}

export interface ScoredItem<T> {
  item: T;
  score: number;
}

/**
 * Trả về tối đa `k` item có embedding gần với `query` nhất,
 * sắp xếp theo điểm tương tự giảm dần.
 *
 * @param query vector embedding của câu hỏi.
 * @param items danh sách `{ item, embedding }` cần xếp hạng.
 * @param k số kết quả tối đa (`k <= 0` trả mảng rỗng; `k` lớn hơn số
 *   item thì trả hết, đã sắp xếp).
 */
export function topKBySimilarity<T>(
  query: number[],
  items: Array<{ item: T; embedding: number[] }>,
  k: number,
): ScoredItem<T>[] {
  if (k <= 0 || items.length === 0) return [];
  return items
    .map(({ item, embedding }) => ({
      item,
      score: cosineSimilarity(query, embedding),
    }))
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
}
