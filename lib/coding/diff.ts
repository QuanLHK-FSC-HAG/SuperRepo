/**
 * lib/coding/diff.ts — Tạo diff đơn giản theo dòng, không cần thư viện ngoài.
 *
 * Thuật toán: LCS (dãy con chung dài nhất) trên các dòng bằng quy hoạch
 * động. Đủ dùng cho file code vừa và nhỏ (vài nghìn dòng). Khi tích
 * `số dòng cũ × số dòng mới` quá lớn (> 2.000.000 ô) thì dùng cách dự phòng
 * rẻ hơn: giữ nguyên tiền tố + hậu tố chung, phần giữa coi như xóa hết rồi
 * thêm mới — vẫn đúng, chỉ kém tối ưu ở phần giữa.
 *
 * Quy ước dòng: tách bằng `\n`; dòng trống cuối do file kết thúc bằng
 * newline không tính là một dòng. Text rỗng = 0 dòng.
 */

export type DiffLineType = "same" | "add" | "del";

export interface DiffLine {
  type: DiffLineType;
  text: string;
}

function splitLines(text: string): string[] {
  if (text === "") return [];
  const lines = text.split("\n");
  // File kết thúc bằng newline thì phần tử cuối "" không phải một dòng.
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** Ngưỡng ô DP — vượt thì dùng cách dự phòng (tiền tố + hậu tố chung). */
const DP_CELL_LIMIT = 2_000_000;

/**
 * So sánh 2 văn bản theo dòng.
 *
 * @returns mảng dòng theo đúng thứ tự: `same` = giữ nguyên, `del` = chỉ có
 *   ở bản cũ, `add` = chỉ có ở bản mới.
 */
export function simpleDiff(oldText: string, newText: string): DiffLine[] {
  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);
  const n = oldLines.length;
  const m = newLines.length;

  if (n === 0) return newLines.map((text) => ({ type: "add" as const, text }));
  if (m === 0) return oldLines.map((text) => ({ type: "del" as const, text }));

  if (n * m > DP_CELL_LIMIT) return fallbackDiff(oldLines, newLines);
  return lcsDiff(oldLines, newLines);
}

/** Diff bằng LCS đầy đủ (quy hoạch động, bảng (n+1) × (m+1)). */
function lcsDiff(oldLines: string[], newLines: string[]): DiffLine[] {
  const n = oldLines.length;
  const m = newLines.length;
  // dp[i * (m + 1) + j] = độ dài LCS của oldLines[i..] và newLines[j..].
  const dp = new Int32Array((n + 1) * (m + 1));
  const stride = m + 1;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * stride + j] =
        oldLines[i] === newLines[j]
          ? dp[(i + 1) * stride + (j + 1)] + 1
          : Math.max(dp[(i + 1) * stride + j], dp[i * stride + (j + 1)]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      result.push({ type: "same", text: oldLines[i] });
      i++;
      j++;
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
      result.push({ type: "del", text: oldLines[i] });
      i++;
    } else {
      result.push({ type: "add", text: newLines[j] });
      j++;
    }
  }
  while (i < n) result.push({ type: "del", text: oldLines[i++] });
  while (j < m) result.push({ type: "add", text: newLines[j++] });
  return result;
}

/** Diff dự phòng: tiền tố + hậu tố chung, phần giữa xóa hết rồi thêm mới. */
function fallbackDiff(oldLines: string[], newLines: string[]): DiffLine[] {
  let prefix = 0;
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] ===
      newLines[newLines.length - 1 - suffix]
  ) {
    suffix++;
  }
  const result: DiffLine[] = [];
  for (let i = 0; i < prefix; i++) {
    result.push({ type: "same", text: oldLines[i] });
  }
  for (let i = prefix; i < oldLines.length - suffix; i++) {
    result.push({ type: "del", text: oldLines[i] });
  }
  for (let j = prefix; j < newLines.length - suffix; j++) {
    result.push({ type: "add", text: newLines[j] });
  }
  for (let i = oldLines.length - suffix; i < oldLines.length; i++) {
    result.push({ type: "same", text: oldLines[i] });
  }
  return result;
}

/** Đếm nhanh số dòng từng loại trong một diff (để UI hiển thị tóm tắt). */
export function diffStats(diff: DiffLine[]): {
  same: number;
  add: number;
  del: number;
} {
  const stats = { same: 0, add: 0, del: 0 };
  for (const line of diff) stats[line.type]++;
  return stats;
}
