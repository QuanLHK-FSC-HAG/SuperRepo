/**
 * lib/ai/models.test.ts — Kiểm tra danh sách model cấu hình.
 *
 * Quy tắc bắt buộc: mặc định CHỈ có model miễn phí; model trả phí chỉ xuất
 * hiện khi `ALLOW_PAID_MODEL_FALLBACK=true` và đã khai trong `PAID_MODELS`
 * (hiện đang rỗng).
 */
import { describe, expect, it } from "vitest";

import {
  ALLOW_PAID_FALLBACK,
  FREE_MODELS,
  PAID_MODELS,
  getAvailableModels,
  isModelAllowed,
} from "./models";

describe("FREE_MODELS", () => {
  it("có ít nhất một model miễn phí và mọi model đều free: true", () => {
    expect(FREE_MODELS.length).toBeGreaterThan(0);
    for (const m of FREE_MODELS) {
      expect(m.free).toBe(true);
      expect(m.id).toBeTruthy();
      expect(m.model).toBeTruthy();
      expect(["gemini", "openrouter", "ollama"]).toContain(m.provider);
    }
  });

  it("gồm đúng các model free đã chốt: gemini-2.5-flash, gemini-2.5-flash-lite, openrouter/free, ollama", () => {
    const ids = FREE_MODELS.map((m) => m.id);
    expect(ids).toContain("gemini-2.5-flash");
    expect(ids).toContain("gemini-2.5-flash-lite");
    expect(ids).toContain("openrouter-free");
    expect(ids).toContain("ollama-llama3.1");
    const models = FREE_MODELS.map((m) => m.model);
    expect(models).toContain("gemini-2.5-flash");
    expect(models).toContain("gemini-2.5-flash-lite");
    expect(models).toContain("openrouter/free");
  });
});

describe("getAvailableModels / isModelAllowed (mặc định, fallback tắt)", () => {
  it("mặc định không bật fallback trả phí", () => {
    // Chạy test khi chưa set ALLOW_PAID_MODEL_FALLBACK=true.
    expect(ALLOW_PAID_FALLBACK).toBe(false);
  });

  it("danh sách khả dụng mặc định chỉ gồm model miễn phí", () => {
    const available = getAvailableModels();
    expect(available.length).toBe(FREE_MODELS.length);
    for (const m of available) {
      expect("free" in m && m.free).toBe(true);
    }
  });

  it("không có model trả phí nào trong danh sách mặc định", () => {
    expect(PAID_MODELS).toEqual([]);
  });

  it("cho phép model miễn phí đã cấu hình", () => {
    expect(isModelAllowed("gemini-2.5-flash")).toBe(true);
    expect(isModelAllowed("gemini-2.5-flash-lite")).toBe(true);
    expect(isModelAllowed("openrouter-free")).toBe(true);
    expect(isModelAllowed("ollama-llama3.1")).toBe(true);
  });

  it("từ chối model trả phí / model lạ khi fallback tắt", () => {
    expect(isModelAllowed("gpt-4o")).toBe(false);
    expect(isModelAllowed("openai/gpt-5")).toBe(false);
    expect(isModelAllowed("gemini-2.5-pro")).toBe(false);
    expect(isModelAllowed("")).toBe(false);
    expect(isModelAllowed("claude-sonnet-4")).toBe(false);
  });
});
