import { describe, expect, it } from "vitest";
import { diffStats, simpleDiff, type DiffLine } from "./diff";

function types(diff: DiffLine[]): string[] {
  return diff.map((line) => line.type);
}

describe("simpleDiff", () => {
  it("hai văn bản giống nhau thì toàn dòng giữ nguyên", () => {
    const diff = simpleDiff("a\nb\nc", "a\nb\nc");
    expect(types(diff)).toEqual(["same", "same", "same"]);
    expect(diff.map((line) => line.text)).toEqual(["a", "b", "c"]);
  });

  it("thêm dòng mới ở cuối", () => {
    const diff = simpleDiff("a\nb", "a\nb\nc");
    expect(types(diff)).toEqual(["same", "same", "add"]);
    expect(diff[2]).toEqual({ type: "add", text: "c" });
  });

  it("xóa dòng ở giữa, giữ nguyên dòng xung quanh", () => {
    const diff = simpleDiff("a\nb\nc", "a\nc");
    expect(types(diff)).toEqual(["same", "del", "same"]);
    expect(diff[1]).toEqual({ type: "del", text: "b" });
  });

  it("thay một dòng bằng dòng khác (xóa + thêm)", () => {
    const diff = simpleDiff("const x = 1;", "const x = 2;");
    expect(types(diff)).toEqual(["del", "add"]);
  });

  it("văn bản cũ rỗng thì toàn dòng thêm", () => {
    expect(types(simpleDiff("", "a\nb"))).toEqual(["add", "add"]);
  });

  it("văn bản mới rỗng thì toàn dòng xóa", () => {
    expect(types(simpleDiff("a\nb", ""))).toEqual(["del", "del"]);
  });

  it("cả hai rỗng thì diff rỗng", () => {
    expect(simpleDiff("", "")).toEqual([]);
  });

  it("newline cuối file không tạo thêm dòng rỗng", () => {
    expect(simpleDiff("a\nb\n", "a\nb\n")).toEqual([
      { type: "same", text: "a" },
      { type: "same", text: "b" },
    ]);
  });

  it("dòng thêm ở đầu và xóa ở cuối trong cùng một diff", () => {
    const diff = simpleDiff("b\nc\nd", "a\nb\nc");
    expect(types(diff)).toEqual(["add", "same", "same", "del"]);
  });

  it("dòng trùng lặp vẫn khớp đúng thứ tự (không đảo dòng)", () => {
    const diff = simpleDiff("x\ny\nx", "x\nx");
    // LCS dài nhất: 2 dòng "x" — dòng "y" ở giữa bị xóa.
    expect(types(diff)).toEqual(["same", "del", "same"]);
  });

  it("diffStats đếm đúng từng loại dòng", () => {
    const diff = simpleDiff("a\nb\nc", "a\nc\nd");
    expect(diffStats(diff)).toEqual({ same: 2, add: 1, del: 1 });
  });
});
