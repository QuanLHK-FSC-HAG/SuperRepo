/**
 * lib/adapters/memory/mem0.ts — Adapter trí nhớ dài hạn bằng mem0 (gói `mem0ai` 3.3.1).
 *
 * Mặc định TẮT. Memory chỉ bật theo một trong hai cách — không có cách nào
 * tự bật ngầm, và chưa bật thì API/UI trả 503 / hiện "chưa bật":
 *  1. Mem0 Platform (cloud): có `MEM0_API_KEY` → gọi `MemoryClient`
 *     (export chính của gói `mem0ai`, xem `dist/index.d.ts`).
 *  2. Mem0 OSS (tự host): `MEM0_OSS_ENABLED=true` → dùng lớp `Memory`
 *     từ `mem0ai/oss` (export `./oss` của gói, xem `dist/oss/index.d.ts`).
 *     Nếu cả hai đều có thì ưu tiên Platform.
 *
 * CẢNH BÁO QUAN TRỌNG — LLM/embedding mặc định của mem0 là OpenAI TRẢ PHÍ:
 * mem0 (cả Platform lẫn OSS) mặc định dùng OpenAI cho LLM và embedding.
 * Adapter này KHÔNG BAO GIỜ dùng mặc định đó — khi bật OSS, LLM và
 * embedding LUÔN được cấu hình lại sang provider miễn phí:
 *  - `gemini` (mặc định): LLM `gemini-2.0-flash`, embedding
 *    `text-embedding-004`, dùng `GOOGLE_GENERATIVE_AI_API_KEY`
 *    (cùng key Gemini free mà module Chat đã dùng).
 *  - `ollama` (chạy local, không cần key): LLM `llama3.1`, embedding
 *    `nomic-embed-text`, qua `MEM0_OSS_OLLAMA_BASE_URL`
 *    (mặc định `http://localhost:11434`).
 * Vector store OSS dùng provider `memory` (SQLite local của mem0,
 * `MemoryVectorStore`) — không cần thêm Qdrant hay dịch vụ vector nào khác.
 *
 * Dữ liệu luôn gắn với người dùng qua `userId` = email đăng nhập Google,
 * để ký ức của mỗi người tách biệt nhau.
 */

import type { AdapterConfig } from "@/lib/adapters/types";
import type { MemoryConfig } from "mem0ai/oss";

export type MemoryMode = "off" | "platform" | "oss";

export interface MemoryItem {
  id: string;
  memory: string;
  score?: number;
  createdAt?: string;
}

export interface MemoryAdapter {
  config: AdapterConfig;
  mode: MemoryMode;
  /**
   * Chỉ có khi Memory đã bật (`mode !== "off"`); chưa bật thì `undefined`
   * và code gọi PHẢI trả 503 "Memory chưa bật" thay vì gọi hàm này.
   */
  addMemory?: (userId: string, text: string) => Promise<MemoryItem[]>;
  searchMemories?: (
    userId: string,
    query: string,
    topK?: number,
  ) => Promise<MemoryItem[]>;
  listMemories?: (userId: string, topK?: number) => Promise<MemoryItem[]>;
}

type EnvLike = Record<string, string | undefined>;

/** Vector embedding của `text-embedding-004` và `nomic-embed-text` đều 768 chiều. */
const EMBEDDING_DIMENSION = 768;

export const MEMORY_NOT_ENABLED_REASON =
  "Memory chưa bật. Bật bằng MEM0_API_KEY (Mem0 Platform) hoặc MEM0_OSS_ENABLED=true (Mem0 OSS tự host với LLM/embedding miễn phí).";

/**
 * Đọc cấu hình adapter từ biến môi trường (đọc LÚC REQUEST, không đọc lúc
 * import/build để app vẫn build được khi chưa có key).
 */
export function getMemoryAdapter(env: EnvLike = process.env): MemoryAdapter {
  const apiKey = env.MEM0_API_KEY?.trim() ?? "";
  if (apiKey) {
    return {
      config: {
        status: "configured",
        reason: "Memory đã bật qua Mem0 Platform (MEM0_API_KEY).",
      },
      mode: "platform",
      addMemory: (userId, text) => platformAdd(apiKey, userId, text),
      searchMemories: (userId, query, topK) =>
        platformSearch(apiKey, userId, query, topK),
      listMemories: (userId, topK) => platformList(apiKey, userId, topK),
    };
  }

  if (env.MEM0_OSS_ENABLED?.trim() === "true") {
    const built = buildMem0OssConfig(env);
    if (!built.ok) {
      return {
        config: { status: "not-configured", reason: built.reason },
        mode: "off",
      };
    }
    return {
      config: {
        status: "configured",
        reason: `Memory đã bật qua Mem0 OSS tự host (LLM/embedding: ${built.llmProvider}/${built.embedderProvider}, vector store local).`,
      },
      mode: "oss",
      addMemory: (userId, text) => ossAdd(built.config, userId, text),
      searchMemories: (userId, query, topK) =>
        ossSearch(built.config, userId, query, topK),
      listMemories: (userId, topK) => ossList(built.config, userId, topK),
    };
  }

  return {
    config: { status: "not-configured", reason: MEMORY_NOT_ENABLED_REASON },
    mode: "off",
  };
}

// ---------------------------------------------------------------------------
// Mem0 OSS — cấu hình lại LLM/embedding sang provider miễn phí
// ---------------------------------------------------------------------------

export type OssLlmProvider = "gemini" | "ollama";

export type OssConfigResult =
  | {
      ok: true;
      config: MemoryConfig;
      llmProvider: OssLlmProvider;
      embedderProvider: OssLlmProvider;
    }
  | { ok: false; reason: string };

/**
 * Dựng `MemoryConfig` cho mem0 OSS từ biến môi trường.
 * Export riêng để test được logic cấu hình mà không cần khởi tạo client.
 */
export function buildMem0OssConfig(env: EnvLike): OssConfigResult {
  const llmRaw = env.MEM0_OSS_LLM_PROVIDER?.trim().toLowerCase() ?? "";
  if (llmRaw && llmRaw !== "gemini" && llmRaw !== "ollama") {
    return {
      ok: false,
      reason:
        `MEM0_OSS_LLM_PROVIDER="${llmRaw}" chưa được hỗ trợ trong mẫu này. Chỉ dùng "gemini" (free) hoặc "ollama" (local).`,
    };
  }
  const llmProvider: OssLlmProvider =
    llmRaw === "ollama" ? "ollama" : "gemini";

  const embRaw = env.MEM0_OSS_EMBEDDER_PROVIDER?.trim().toLowerCase() ?? "";
  if (embRaw && embRaw !== "gemini" && embRaw !== "ollama") {
    return {
      ok: false,
      reason:
        `MEM0_OSS_EMBEDDER_PROVIDER="${embRaw}" chưa được hỗ trợ trong mẫu này. Chỉ dùng "gemini" (free) hoặc "ollama" (local).`,
    };
  }
  const embedderProvider: OssLlmProvider =
    embRaw === "ollama" ? "ollama" : embRaw === "gemini" ? "gemini" : llmProvider;

  const geminiKey = env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ?? "";
  if (llmProvider === "gemini" && !geminiKey) {
    return {
      ok: false,
      reason:
        "Muốn bật Mem0 OSS với Gemini thì cần GOOGLE_GENERATIVE_AI_API_KEY (key Gemini free). Hoặc đặt MEM0_OSS_LLM_PROVIDER=ollama để chạy local không cần key.",
    };
  }
  if (embedderProvider === "gemini" && !geminiKey) {
    return {
      ok: false,
      reason:
        "Muốn bật Mem0 OSS với embedding Gemini thì cần GOOGLE_GENERATIVE_AI_API_KEY. Hoặc đặt MEM0_OSS_EMBEDDER_PROVIDER=ollama để chạy local không cần key.",
    };
  }

  const ollamaBaseUrl =
    env.MEM0_OSS_OLLAMA_BASE_URL?.trim() || "http://localhost:11434";

  const llmModel =
    env.MEM0_OSS_LLM_MODEL?.trim() ||
    (llmProvider === "gemini" ? "gemini-2.0-flash" : "llama3.1");
  const embedderModel =
    env.MEM0_OSS_EMBEDDER_MODEL?.trim() ||
    (embedderProvider === "gemini" ? "text-embedding-004" : "nomic-embed-text");

  // LƯU Ý: không truyền provider "openai" ở bất cứ đâu — mặc định OpenAI
  // trả phí của mem0 đã bị ghi đè hoàn toàn bằng cấu hình dưới đây.
  const config: MemoryConfig = {
    llm: {
      provider: llmProvider,
      config: {
        model: llmModel,
        apiKey: llmProvider === "gemini" ? geminiKey : undefined,
        baseURL: llmProvider === "ollama" ? ollamaBaseUrl : undefined,
      },
    },
    embedder: {
      provider: embedderProvider,
      config: {
        model: embedderModel,
        apiKey: embedderProvider === "gemini" ? geminiKey : undefined,
        baseURL: embedderProvider === "ollama" ? ollamaBaseUrl : undefined,
        embeddingDims: EMBEDDING_DIMENSION,
      },
    },
    vectorStore: {
      provider: "memory",
      config: {
        collectionName: "superrepo_memories",
        dimension: EMBEDDING_DIMENSION,
        dbPath: env.MEM0_OSS_DB_PATH?.trim() || "./.mem0/memory.db",
      },
    },
  };

  return { ok: true, config, llmProvider, embedderProvider };
}

// ---------------------------------------------------------------------------
// Client dùng chung (chuẩn hóa kết quả Platform và OSS về MemoryItem)
// ---------------------------------------------------------------------------

interface RawMemoryLike {
  id?: string;
  memory?: string;
  data?: { memory?: string };
  score?: number;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

function normalizeMemory(raw: RawMemoryLike, fallbackId: string): MemoryItem | null {
  const text = raw.memory ?? raw.data?.memory ?? "";
  if (!text.trim()) return null;
  const createdAt =
    raw.createdAt instanceof Date
      ? raw.createdAt.toISOString()
      : typeof raw.createdAt === "string"
        ? raw.createdAt
        : undefined;
  return {
    id: raw.id ?? fallbackId,
    memory: text,
    score: typeof raw.score === "number" ? raw.score : undefined,
    createdAt,
  };
}

function normalizeList(raw: unknown): MemoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, i) => normalizeMemory(item as RawMemoryLike, `memory-${i}`))
    .filter((item): item is MemoryItem => item !== null);
}

interface PlatformClientLike {
  add(
    messages: { role: "user" | "assistant"; content: string }[],
    options: { userId: string },
  ): Promise<RawMemoryLike[]>;
  search(
    query: string,
    options: { userId: string; topK?: number },
  ): Promise<{ results: RawMemoryLike[] }>;
  getAll(options: { userId: string }): Promise<{ results: RawMemoryLike[] }>;
}

interface OssClientLike {
  add(
    messages: { role: "user" | "assistant"; content: string }[],
    options: { userId: string },
  ): Promise<{ results: RawMemoryLike[] }>;
  search(
    query: string,
    options: { filters?: { user_id?: string }; topK?: number },
  ): Promise<{ results: RawMemoryLike[] }>;
  getAll(options: {
    filters?: { user_id?: string };
    topK?: number;
  }): Promise<{ results: RawMemoryLike[] }>;
}

/** Cache client theo key để không khởi tạo lại mỗi request. */
const platformClients = new Map<string, Promise<PlatformClientLike>>();
const ossClients = new Map<string, Promise<OssClientLike>>();

async function getPlatformClient(apiKey: string): Promise<PlatformClientLike> {
  const cached = platformClients.get(apiKey);
  if (cached) return cached;
  const created = import("mem0ai").then(
    ({ MemoryClient }) =>
      new MemoryClient({ apiKey }) as unknown as PlatformClientLike,
  );
  platformClients.set(apiKey, created);
  return created;
}

async function getOssClient(config: MemoryConfig): Promise<OssClientLike> {
  const key = JSON.stringify(config);
  const cached = ossClients.get(key);
  if (cached) return cached;
  const created = import("mem0ai/oss").then(
    ({ Memory }) => new Memory(config) as unknown as OssClientLike,
  );
  ossClients.set(key, created);
  return created;
}

async function platformAdd(
  apiKey: string,
  userId: string,
  text: string,
): Promise<MemoryItem[]> {
  const client = await getPlatformClient(apiKey);
  const added = await client.add([{ role: "user", content: text }], { userId });
  return normalizeList(added);
}

async function platformSearch(
  apiKey: string,
  userId: string,
  query: string,
  topK = 10,
): Promise<MemoryItem[]> {
  const client = await getPlatformClient(apiKey);
  const { results } = await client.search(query, { userId, topK });
  return normalizeList(results);
}

async function platformList(
  apiKey: string,
  userId: string,
  topK = 20,
): Promise<MemoryItem[]> {
  const client = await getPlatformClient(apiKey);
  const { results } = await client.getAll({ userId });
  return normalizeList(results).slice(0, topK);
}

async function ossAdd(
  config: MemoryConfig,
  userId: string,
  text: string,
): Promise<MemoryItem[]> {
  const client = await getOssClient(config);
  const { results } = await client.add([{ role: "user", content: text }], {
    userId,
  });
  return normalizeList(results);
}

async function ossSearch(
  config: MemoryConfig,
  userId: string,
  query: string,
  topK = 10,
): Promise<MemoryItem[]> {
  const client = await getOssClient(config);
  const { results } = await client.search(query, {
    filters: { user_id: userId },
    topK,
  });
  return normalizeList(results);
}

async function ossList(
  config: MemoryConfig,
  userId: string,
  topK = 20,
): Promise<MemoryItem[]> {
  const client = await getOssClient(config);
  const { results } = await client.getAll({
    filters: { user_id: userId },
    topK,
  });
  return normalizeList(results);
}
