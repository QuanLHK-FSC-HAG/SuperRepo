import { describe, expect, it } from "vitest";

import { chunkText } from "./chunk";

const SENTENCE =
  "Trí tuệ nhân tạo đang thay đổi cách con người làm việc, học tập và sáng tạo mỗi ngày. ";
const LONG_TEXT = SENTENCE.repeat(200); // ~19.000 ký tự, câu ngắn lặp lại.

describe("chunkText", () => {
  it("trả mảng rỗng với text rỗng hoặc chỉ khoảng trắng", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("   \n\n  ")).toEqual([]);
  });

  it("giữ nguyên text ngắn trong đúng một chunk", () => {
    const text = "Đây là một tài liệu ngắn.";
    expect(chunkText(text)).toEqual([text]);
  });

  it("mọi chunk đều không vượt maxChars mặc định (4.000) với từ bình thường", () => {
    const chunks = chunkText(LONG_TEXT);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(4000);
    }
  });

  it("tôn trọng maxChars tùy chỉnh", () => {
    const chunks = chunkText(LONG_TEXT, 500);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(500);
    }
  });

  it("không cắt giữa từ: nối các chunk lại vẫn giữ nguyên dãy từ", () => {
    const chunks = chunkText(LONG_TEXT, 1000);
    const wordsOriginal = LONG_TEXT.split(/\s+/).filter(Boolean);
    const wordsJoined = chunks.join("\n\n").split(/\s+/).filter(Boolean);
    expect(wordsJoined).toEqual(wordsOriginal);
  });

  it("không tách đoạn văn vừa trong một chunk", () => {
    const para1 = "Đoạn một ngắn gọn.";
    const para2 = "Đoạn hai cũng ngắn.";
    const chunks = chunkText(`${para1}\n\n${para2}`, 100);
    expect(chunks).toEqual([`${para1}\n\n${para2}`]);
  });

  it("từ đơn dài hơn maxChars vẫn giữ nguyên, không bị cắt đôi", () => {
    const longWord = "a".repeat(50);
    const chunks = chunkText(`từ ngắn ${longWord} từ ngắn`, 20);
    // Từ dài được giữ nguyên trong đúng một chunk, không bị cắt đôi.
    expect(chunks).toContain(longWord);
    for (const chunk of chunks) {
      if (chunk === longWord) continue;
      expect(chunk).not.toContain("a");
    }
  });

  it("ném lỗi khi maxChars không hợp lệ", () => {
    expect(() => chunkText("abc", 0)).toThrow();
    expect(() => chunkText("abc", -10)).toThrow();
  });
});
