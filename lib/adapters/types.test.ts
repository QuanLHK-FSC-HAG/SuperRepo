import { describe, expect, it } from "vitest";
import { statusLabelVi, type AdapterStatus } from "./types";

describe("statusLabelVi", () => {
  it.each([
    ["configured", "Đã cấu hình"],
    ["not-configured", "Chưa cấu hình"],
    ["unsupported-on-vercel", "Không chạy trên Vercel"],
  ] as [AdapterStatus, string][])("trả nhãn tiếng Việt cho %s", (status, expected) => {
    expect(statusLabelVi(status)).toBe(expected);
  });
});
