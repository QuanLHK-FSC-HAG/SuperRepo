/**
 * lib/ai/limits.test.ts — Kiểm tra giới hạn dùng key chung (30 tin/giờ).
 */
import { beforeEach, describe, expect, it } from "vitest";

import {
  FREE_SHARED_LIMIT_PER_HOUR,
  __resetRateLimits,
  checkRateLimit,
} from "./limits";

describe("checkRateLimit", () => {
  beforeEach(() => {
    __resetRateLimits();
  });

  it("giới hạn mặc định là 30 tin nhắn/giờ", () => {
    expect(FREE_SHARED_LIMIT_PER_HOUR).toBe(30);
  });

  it("cho phép đúng 30 tin đầu, tin 31 bị từ chối", () => {
    const user = "hs@example.com";
    for (let i = 1; i <= 30; i++) {
      const r = checkRateLimit(user, false);
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(30 - i);
    }
    const over = checkRateLimit(user, false);
    expect(over.allowed).toBe(false);
    expect(over.remaining).toBe(0);
  });

  it("người dùng khác nhau có hạn mức độc lập", () => {
    const a = "a@example.com";
    const b = "b@example.com";
    for (let i = 0; i < 30; i++) checkRateLimit(a, false);
    expect(checkRateLimit(a, false).allowed).toBe(false);
    expect(checkRateLimit(b, false).allowed).toBe(true);
  });

  it("người dùng BYOK được miễn giới hạn", () => {
    const user = "byok@example.com";
    for (let i = 0; i < 100; i++) {
      const r = checkRateLimit(user, true);
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(Number.POSITIVE_INFINITY);
    }
  });
});
