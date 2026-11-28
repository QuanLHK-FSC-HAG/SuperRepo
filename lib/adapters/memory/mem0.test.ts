import { describe, expect, it } from "vitest";

import { buildMem0OssConfig, getMemoryAdapter } from "./mem0";

describe("getMemoryAdapter — mặc định TẮT", () => {
  it("chưa bật khi không có biến môi trường nào, không có hàm nào", () => {
    const adapter = getMemoryAdapter({});
    expect(adapter.mode).toBe("off");
    expect(adapter.config.status).toBe("not-configured");
    expect(adapter.addMemory).toBeUndefined();
    expect(adapter.searchMemories).toBeUndefined();
    expect(adapter.listMemories).toBeUndefined();
  });

  it("không bật khi MEM0_OSS_ENABLED=false dù có key Gemini", () => {
    const adapter = getMemoryAdapter({
      MEM0_OSS_ENABLED: "false",
      GOOGLE_GENERATIVE_AI_API_KEY: "fake-key",
    });
    expect(adapter.mode).toBe("off");
    expect(adapter.config.status).toBe("not-configured");
  });
});

describe("getMemoryAdapter — Mem0 Platform", () => {
  it("đã cấu hình khi có MEM0_API_KEY", () => {
    const adapter = getMemoryAdapter({ MEM0_API_KEY: "m0-test-key" });
    expect(adapter.mode).toBe("platform");
    expect(adapter.config.status).toBe("configured");
    expect(typeof adapter.addMemory).toBe("function");
    expect(typeof adapter.searchMemories).toBe("function");
    expect(typeof adapter.listMemories).toBe("function");
  });

  it("ưu tiên Platform khi vừa có MEM0_API_KEY vừa bật OSS", () => {
    const adapter = getMemoryAdapter({
      MEM0_API_KEY: "m0-test-key",
      MEM0_OSS_ENABLED: "true",
    });
    expect(adapter.mode).toBe("platform");
  });
});

describe("getMemoryAdapter — Mem0 OSS", () => {
  it("not-configured khi bật OSS mà thiếu key Gemini (LLM mặc định gemini)", () => {
    const adapter = getMemoryAdapter({ MEM0_OSS_ENABLED: "true" });
    expect(adapter.mode).toBe("off");
    expect(adapter.config.status).toBe("not-configured");
    expect(adapter.config.reason).toContain("GOOGLE_GENERATIVE_AI_API_KEY");
    expect(adapter.addMemory).toBeUndefined();
  });

  it("đã cấu hình khi bật OSS + có key Gemini", () => {
    const adapter = getMemoryAdapter({
      MEM0_OSS_ENABLED: "true",
      GOOGLE_GENERATIVE_AI_API_KEY: "fake-gemini-key",
    });
    expect(adapter.mode).toBe("oss");
    expect(adapter.config.status).toBe("configured");
    expect(typeof adapter.addMemory).toBe("function");
  });

  it("đã cấu hình khi bật OSS với Ollama (không cần key)", () => {
    const adapter = getMemoryAdapter({
      MEM0_OSS_ENABLED: "true",
      MEM0_OSS_LLM_PROVIDER: "ollama",
      MEM0_OSS_EMBEDDER_PROVIDER: "ollama",
    });
    expect(adapter.mode).toBe("oss");
    expect(adapter.config.status).toBe("configured");
  });

  it("not-configured khi provider OSS không thuộc danh sách miễn phí", () => {
    const adapter = getMemoryAdapter({
      MEM0_OSS_ENABLED: "true",
      MEM0_OSS_LLM_PROVIDER: "openai",
    });
    expect(adapter.mode).toBe("off");
    expect(adapter.config.status).toBe("not-configured");
    expect(adapter.config.reason).toContain("openai");
  });
});

describe("buildMem0OssConfig — LLM/embedding LUÔN là provider miễn phí", () => {
  it("mặc định Gemini: LLM gemini-2.0-flash, embedding text-embedding-004, vector store memory", () => {
    const result = buildMem0OssConfig({
      GOOGLE_GENERATIVE_AI_API_KEY: "fake-gemini-key",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.llmProvider).toBe("gemini");
    expect(result.embedderProvider).toBe("gemini");
    // Không bao giờ dùng mặc định OpenAI trả phí của mem0.
    expect(result.config.llm?.provider).not.toBe("openai");
    expect(result.config.embedder?.provider).not.toBe("openai");
    expect(result.config.llm?.provider).toBe("gemini");
    expect(result.config.embedder?.provider).toBe("gemini");
    expect(result.config.llm?.config.model).toBe("gemini-2.0-flash");
    expect(result.config.embedder?.config.model).toBe("text-embedding-004");
    expect(result.config.vectorStore?.provider).toBe("memory");
    expect(result.config.vectorStore?.config.dimension).toBe(768);
  });

  it("Ollama: không cần key, dùng base URL đã cấu hình", () => {
    const result = buildMem0OssConfig({
      MEM0_OSS_LLM_PROVIDER: "ollama",
      MEM0_OSS_EMBEDDER_PROVIDER: "ollama",
      MEM0_OSS_OLLAMA_BASE_URL: "http://ollama:11434",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.llm?.provider).toBe("ollama");
    expect(result.config.llm?.config.baseURL).toBe("http://ollama:11434");
    expect(result.config.embedder?.config.baseURL).toBe("http://ollama:11434");
  });

  it("trả lỗi rõ ràng khi thiếu key Gemini", () => {
    const result = buildMem0OssConfig({});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain("GOOGLE_GENERATIVE_AI_API_KEY");
  });
});
