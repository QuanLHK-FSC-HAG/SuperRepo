/**
 * lib/adapters/coding/opencode.ts — Adapter OpenCode (coding agent thật).
 *
 * ĐÃ KIỂM TRA với `@opencode-ai/sdk` 1.19.6 đã cài trong repo:
 * - `createOpencodeClient({ baseUrl })` tạo client nối tới server OpenCode.
 * - `client.app.agents()` liệt kê agent (`build`, `plan`, ...).
 * - `client.session.list()` / `.create({ body: { title } })` /
 *   `.prompt({ path: { id }, body: { parts: [{ type: "text", text }], agent } })`.
 *
 * ⚠️ KHÔNG CHẠY AGENT TRÊN VERCEL: OpenCode cần tiến trình server dài hạn
 * + shell riêng nên không thể chạy trong serverless Vercel. Adapter này
 * CHỈ NỐI tới server OpenCode chạy ở máy người dùng hoặc sandbox riêng
 * (qua `OPENCODE_SERVER_URL`). Tuyệt đối KHÔNG dùng `createOpencode()` /
 * `createOpencodeServer()` ở đây — hai hàm đó tự khởi động server local,
 * sẽ lỗi (hoặc tệ hơn: chạy code không tin cậy) trên Vercel.
 *
 * - Chưa có `OPENCODE_SERVER_URL` → status `not-configured`, UI hiện
 *   "chưa cấu hình", mọi hàm gọi server ném lỗi tiếng Việt (route trả 503).
 * - Server OpenCode mặc định không yêu cầu auth khi chạy local; nếu server
 *   của người triển khai đặt sau proxy có auth thì cấu hình thêm
 *   `OPENCODE_SERVER_TOKEN` (gửi dạng Bearer) — token này cũng chỉ đọc
 *   phía server, không lộ ra client.
 */

import { createOpencodeClient, type OpencodeClient } from "@opencode-ai/sdk";

import type { AdapterConfig } from "@/lib/adapters/types";

/** Tóm tắt một agent OpenCode (đủ để UI hiển thị lựa chọn). */
export interface OpencodeAgent {
  name: string;
  description?: string;
  mode: string;
  builtIn: boolean;
}

/** Tóm tắt một session OpenCode. */
export interface OpencodeSession {
  id: string;
  title: string;
  directory: string;
  createdAt: number;
  updatedAt: number;
}

export class OpencodeError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "OpencodeError";
    this.status = status;
    this.code = code;
  }
}

/** Đọc URL server lúc request — build không cần biến này. */
export function getOpencodeServerUrl(): string | undefined {
  const url = process.env.OPENCODE_SERVER_URL?.trim();
  return url || undefined;
}

function normalizeUrl(raw: string): string {
  let url: string;
  try {
    url = new URL(raw).toString();
  } catch {
    throw new OpencodeError(
      503,
      "NOT_CONFIGURED",
      `OPENCODE_SERVER_URL không phải URL hợp lệ: "${raw}". Ví dụ đúng: http://localhost:4096 (server OpenCode chạy trên máy của bạn).`,
    );
  }
  if (!/^https?:\/\//.test(url)) {
    throw new OpencodeError(
      503,
      "NOT_CONFIGURED",
      "OPENCODE_SERVER_URL phải bắt đầu bằng http:// hoặc https://.",
    );
  }
  return url.replace(/\/+$/, "");
}

/** Trạng thái cấu hình adapter — để UI/API hiển thị "chưa cấu hình". */
export function getOpencodeConfig(): AdapterConfig {
  const url = getOpencodeServerUrl();
  if (!url) {
    return {
      status: "not-configured",
      reason:
        "Chưa cấu hình OpenCode server (thiếu OPENCODE_SERVER_URL). Agent chạy code chỉ dùng được khi có server OpenCode chạy ở máy của bạn hoặc sandbox riêng — không chạy trên Vercel.",
    };
  }
  return {
    status: "configured",
    reason: `Đã nối tới OpenCode server ngoài (${url}). Agent chạy code trên server đó, không chạy trên Vercel.`,
  };
}

/** `true` khi đã cấu hình URL server OpenCode. */
export function isOpencodeConfigured(): boolean {
  return Boolean(getOpencodeServerUrl());
}

function buildClient(): OpencodeClient {
  const rawUrl = getOpencodeServerUrl();
  if (!rawUrl) {
    throw new OpencodeError(
      503,
      "NOT_CONFIGURED",
      "Chưa cấu hình OpenCode server. Cấu hình OPENCODE_SERVER_URL trỏ tới server OpenCode đang chạy (ví dụ http://localhost:4096) rồi thử lại.",
    );
  }
  const baseUrl = normalizeUrl(rawUrl);
  const token = process.env.OPENCODE_SERVER_TOKEN?.trim();
  return createOpencodeClient({
    baseUrl,
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  });
}

/** Lấy client SDK, hoặc ném lỗi 503 tiếng Việt khi chưa cấu hình. */
export function getOpencodeClient(): OpencodeClient {
  return buildClient();
}

/**
 * Chuyển lỗi SDK (object `error` của hey-api) thành chuỗi đọc được.
 * Nhận `unknown` để không thu hẹp kiểu của response: KHÔNG viết
 * `typeof res.error === "string" ? res.error : ...` ngay trong code gọi
 * SDK — `error` của SDK là object nên nhánh `typeof === "string"` sẽ
 * khiến TypeScript thu hẹp response thành `never` (lỗi TS2339).
 */
function formatSdkError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    const text = JSON.stringify(error);
    return text && text !== "{}" ? text : "Lỗi không rõ từ OpenCode server.";
  } catch {
    return "Lỗi không rõ từ OpenCode server.";
  }
}

function toOpencodeError(error: unknown): OpencodeError {
  if (error instanceof OpencodeError) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|Failed to fetch/i.test(message)) {
    return new OpencodeError(
      502,
      "SERVER_UNREACHABLE",
      "Không nối được tới OpenCode server. Kiểm tra server OpenCode có đang chạy không và OPENCODE_SERVER_URL có đúng không.",
    );
  }
  return new OpencodeError(
    502,
    "OPENCODE_ERROR",
    `OpenCode server trả lỗi: ${message}`,
  );
}

/** Kiểm tra server có phản hồi không (gọi `app.agents()` làm ping). */
export async function checkOpencodeHealth(): Promise<{
  ok: boolean;
  agents: OpencodeAgent[];
  serverUrl: string;
}> {
  const client = buildClient();
  const serverUrl = normalizeUrl(getOpencodeServerUrl() ?? "");
  try {
    const res = await client.app.agents();
    if (res.error) {
      throw new Error(formatSdkError(res.error));
    }
    const agents = (res.data ?? []).map((agent) => ({
      name: agent.name,
      description: agent.description,
      mode: agent.mode,
      builtIn: agent.builtIn,
    }));
    return { ok: true, agents, serverUrl };
  } catch (error) {
    throw toOpencodeError(error);
  }
}

/** Liệt kê session đang có trên OpenCode server. */
export async function listOpencodeSessions(): Promise<OpencodeSession[]> {
  const client = buildClient();
  try {
    const res = await client.session.list();
    if (res.error) {
      throw new Error(formatSdkError(res.error));
    }
    return (res.data ?? []).map((session) => ({
      id: session.id,
      title: session.title,
      directory: session.directory,
      createdAt: session.time.created,
      updatedAt: session.time.updated,
    }));
  } catch (error) {
    throw toOpencodeError(error);
  }
}

/** Tạo session mới trên OpenCode server (agent mặc định: `build`). */
export async function createOpencodeSession(
  title: string,
  directory?: string,
): Promise<OpencodeSession> {
  const client = buildClient();
  try {
    // Ghi rõ `<false>` để kiểu trả về là union `{ data, error }` tường minh
    // (không ném lỗi mà trả về `error` để code tự xử lý).
    const res = await client.session.create<false>({
      body: { title: title.trim() || "SuperRepo Coding" },
      ...(directory ? { query: { directory } } : {}),
    });
    if (res.error || !res.data) {
      throw new Error(
        res.error ? formatSdkError(res.error) : "Server không trả về session.",
      );
    }
    const session = res.data;
    return {
      id: session.id,
      title: session.title,
      directory: session.directory,
      createdAt: session.time.created,
      updatedAt: session.time.updated,
    };
  } catch (error) {
    throw toOpencodeError(error);
  }
}

/**
 * Gửi một prompt tới session OpenCode và chờ agent trả lời.
 * `agent`: `"build"` (toàn quyền, mặc định) hoặc `"plan"` (chỉ đọc, chỉ lập kế hoạch).
 * Lưu ý: prompt này chạy code/thao tác file TRÊN SERVER OPENCODE NGOÀI —
 * chỉ gửi khi người dùng đã xác nhận server đó là máy/sandbox của họ.
 */
export async function promptOpencodeSession(
  sessionId: string,
  prompt: string,
  agent: "build" | "plan" = "build",
): Promise<unknown> {
  if (!sessionId.trim()) {
    throw new OpencodeError(400, "BAD_REQUEST", "Thiếu id session OpenCode.");
  }
  if (!prompt.trim()) {
    throw new OpencodeError(400, "BAD_REQUEST", "Nhập nội dung yêu cầu gửi cho agent.");
  }
  const client = buildClient();
  try {
    // Ghi rõ `<false>` (xem ghi chú ở createOpencodeSession).
    const res = await client.session.prompt<false>({
      path: { id: sessionId.trim() },
      body: {
        agent,
        parts: [{ type: "text", text: prompt.trim() }],
      },
    });
    if (res.error) {
      throw new Error(formatSdkError(res.error));
    }
    return res.data;
  } catch (error) {
    throw toOpencodeError(error);
  }
}
