/**
 * Test hàm tương tự cosine + xếp hạng top-K.
 *
 * Chạy: `npx vitest run lib/rag/cosine.test.ts`
 * (hoặc `pnpm test` khi Scaffold thêm script test cho repo).
 */
import { describe, expect, test } from 'vitest';
import { cosineSimilarity, topKBySimilarity } from './cosine';

describe('cosineSimilarity', () => {
  test('vector giống nhau = 1', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBe(1);
    expect(cosineSimilarity([2, 4], [1, 2])).toBe(1); // Cùng hướng, khác độ dài.
  });

  test('vector trực giao = 0', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBe(0);
  });

  test('vector ngược hướng = -1', () => {
    expect(cosineSimilarity([1, 2], [-1, -2])).toBe(-1);
  });

  test('vector toàn 0 = 0 (không chia cho 0)', () => {
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0);
    expect(cosineSimilarity([1, 2], [0, 0])).toBe(0);
  });

  test('vector rỗng hoặc khác độ dài = 0 (không ném lỗi)', () => {
    expect(cosineSimilarity([], [1, 2])).toBe(0);
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0);
  });

  test('giá trị trung gian nằm trong [-1, 1]', () => {
    const score = cosineSimilarity([1, 1], [1, 0]);
    expect(score > 0.7 && score < 0.71).toBeTruthy(); // ~1/√2
  });
});

describe('topKBySimilarity', () => {
  const items = [
    { item: 'trực giao', embedding: [0, 1] },
    { item: 'giống hệt', embedding: [1, 0] },
    { item: 'gần giống', embedding: [0.9, 0.1] },
    { item: 'ngược hướng', embedding: [-1, 0] },
  ];

  test('top-K đúng thứ tự điểm giảm dần', () => {
    const top2 = topKBySimilarity([1, 0], items, 2);
    expect(top2.map((r) => r.item)).toEqual(['giống hệt', 'gần giống']);
    expect(top2[0].score).toBe(1);
    expect(top2[1].score > 0.9 && top2[1].score < 1).toBeTruthy();
  });

  test('k lớn hơn số item thì trả hết, đã sắp xếp', () => {
    const all = topKBySimilarity([1, 0], items, 10);
    expect(all.length).toBe(4);
    expect(all[3].item).toBe('ngược hướng');
    expect(all[3].score).toBe(-1);
  });

  test('k = 0 hoặc âm trả mảng rỗng', () => {
    expect(topKBySimilarity([1, 0], items, 0)).toEqual([]);
    expect(topKBySimilarity([1, 0], items, -3)).toEqual([]);
  });

  test('danh sách rỗng trả mảng rỗng', () => {
    expect(topKBySimilarity([1, 0], [], 5)).toEqual([]);
  });
});
