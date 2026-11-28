/**
 * app/api/research/route.ts — API tác vụ nghiên cứu (GPT Researcher worker ngoài).
 *
 * - GET: liệt kê tác vụ nghiên cứu của người dùng hiện tại.
 *   Tác vụ lưu ở tab `settings` của Google Sheets (key `research-tasks`,
 *   dạng JSON) khi database đã cấu hình. Chưa có database thì trả mảng
 *   rỗng + `dbConfigured: false` + ghi chú — client khi đó lưu tạm phía
 *   trình duyệt (localStorage), tác vụ không mất khi reload ở máy đó.
 * - POST: tạo tác vụ `{ topic, depth }` và chạy qua adapter.
 *   Chưa cấu hình worker → 503 tiếng Việt "chưa cấu hình worker nghiên
 *   cứu", KHÔNG trả báo cáo giả. Worker lỗi → 502 kèm thông báo.
 *
 * Nghiên cứu sâu có thể mất vài phút nên route cho phép chạy tối đa 300s.
 * Mọi route đều kiểm tra phiên bằng `getServerSession(authOptions)`.
 */

import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getDb, type DbAdapter } from "@/lib/db";
import {
  depthToReportType,
  getResearchAdapter,
  isResearchDepth,
  RESEARCH_DEPTH_LABELS,
  type ResearchDepth,
  type ResearchTask,
} from "@/lib/adapters/research/gpt-researcher";

export const maxDuration = 300;

const SETTINGS_KEY = "research-tasks";
const MAX_STORED_TASKS = 20;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

function newTaskId(): string {
  return crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

async function readStoredTasks(
  db: DbAdapter,
  userId: string,
): Promise<ResearchTask[]> {
  try {
    const raw = await db.getSetting(userId, SETTINGS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is ResearchTask =>
        !!t && typeof t === "object" && typeof (t as ResearchTask).id === "string",
    );
  } catch {
    return [];
  }
}

async function writeStoredTasks(
  db: DbAdapter,
  userId: string,
  tasks: ResearchTask[],
): Promise<void> {
  try {
    await db.setSetting(
      userId,
      SETTINGS_KEY,
      JSON.stringify(tasks.slice(0, MAX_STORED_TASKS)),
    );
  } catch {
    // Lưu lịch sử lỗi thì bỏ qua — không chặn việc trả kết quả nghiên cứu.
  }
}

export async function GET(): Promise<Response> {
  const session = await getServerSession(authOptions);
  const userEmail = session?.user?.email;
  if (!session?.user || !userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng nghiên cứu.",
      "UNAUTHORIZED",
      401,
    );
  }

  const adapter = getResearchAdapter();
  const db = getDb();
  if (!db) {
    return Response.json({
      status: adapter.config,
      dbConfigured: false,
      tasks: [],
      note: "Database (Google Sheets) chưa cấu hình nên tác vụ nghiên cứu chỉ lưu tạm trên trình duyệt này.",
    });
  }

  const tasks = await readStoredTasks(db, userEmail);
  return Response.json({ status: adapter.config, dbConfigured: true, tasks });
}

export async function POST(req: Request): Promise<Response> {
  const session = await getServerSession(authOptions);
  const userEmail = session?.user?.email;
  if (!session?.user || !userEmail) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng nghiên cứu.",
      "UNAUTHORIZED",
      401,
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Body phải là object JSON.");
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError(
      "Yêu cầu không hợp lệ (body JSON sai định dạng).",
      "BAD_REQUEST",
      400,
    );
  }

  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  if (!topic) {
    return jsonError("Chủ đề nghiên cứu không được để trống.", "BAD_REQUEST", 400);
  }
  if (topic.length > 500) {
    return jsonError(
      "Chủ đề nghiên cứu tối đa 500 ký tự.",
      "BAD_REQUEST",
      400,
    );
  }
  const depth: ResearchDepth = isResearchDepth(body.depth)
    ? body.depth
    : "medium";

  const adapter = getResearchAdapter();
  if (adapter.config.status !== "configured" || !adapter.runTask) {
    return jsonError(
      "Chưa cấu hình worker nghiên cứu. GPT Researcher chạy Python + FastAPI ngoài Vercel — cần triển khai worker riêng và cấu hình GPT_RESEARCHER_API_URL trên server.",
      "RESEARCH_NOT_CONFIGURED",
      503,
    );
  }

  const createdAt = nowIso();
  const task: ResearchTask = {
    id: newTaskId(),
    topic,
    depth,
    status: "running",
    sources: [],
    createdAt,
    updatedAt: createdAt,
  };

  try {
    const result = await adapter.runTask({ topic, depth });
    task.status = "completed";
    task.report = result.report;
    task.sources = result.sources;
    task.updatedAt = nowIso();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[research] Lỗi worker:", message);
    task.status = "failed";
    task.error = message;
    task.updatedAt = nowIso();
    const db = getDb();
    if (db) {
      const tasks = await readStoredTasks(db, userEmail);
      await writeStoredTasks(db, userEmail, [task, ...tasks]);
    }
    return Response.json(
      { task, error: message, code: "RESEARCH_FAILED" },
      { status: 502 },
    );
  }

  const db = getDb();
  if (db) {
    const tasks = await readStoredTasks(db, userEmail);
    await writeStoredTasks(db, userEmail, [task, ...tasks]);
  }

  return Response.json({
    task,
    reportType: depthToReportType(depth),
    depthLabel: RESEARCH_DEPTH_LABELS[depth],
  });
}
