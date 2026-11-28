/**
 * Adapter database dùng Google Sheets API v4 (gói `googleapis`).
 *
 * Xác thực: Service Account — server đọc 3 biến môi trường:
 * - `GOOGLE_SHEETS_SPREADSHEET_ID`: id của spreadsheet làm database
 *   (phần giữa URL: docs.google.com/spreadsheets/d/<ID>/edit).
 * - `GOOGLE_SERVICE_ACCOUNT_EMAIL`: email của service account.
 * - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`: private key (PEM). Khi lưu trong
 *   `.env`, key thường chứa ký tự `\n` dạng chữ (backslash + n) nên code
 *   phải đổi `\\n` thành ký tự xuống dòng thật trước khi dùng.
 *
 * Ghi chú kỹ thuật:
 * - `googleapis` rất nặng (~246 MB giải nén) nên chỉ import động
 *   (`await import('googleapis')`) khi lần đầu gọi Sheets API, tránh kéo
 *   cả gói vào mọi lần load module.
 * - Mọi lỗi từ Google API đều được bọc lại thành `Error` tiếng Việt rõ ràng
 *   (thiếu env, không có quyền, spreadsheet không tồn tại...) — app không
 *   bao giờ crash vì adapter, UI chỉ cần hiện thông báo đó.
 * - `ensureTabs()` tự tạo tab thiếu kèm header, chạy lười (lazy) trước lần
 *   đọc/ghi đầu tiên và chỉ chạy khi adapter đã được cấu hình.
 */

import type { AdapterConfig } from '@/lib/adapters/types';
import type { sheets_v4 } from 'googleapis';
import { SHEET_LIMITS, SHEET_TAB_ORDER, SHEET_TABS } from './schema';
import type {
  ChatMessageRecord,
  ChatMessageRole,
  ChatRecord,
  DbAdapter,
  DocumentRecord,
  EmbeddingRecord,
  ProjectRecord,
  Role,
  SettingRecord,
  UserRecord,
} from './types';

/** Cấu hình đã đọc từ biến môi trường (đủ 3 giá trị mới được coi là có). */
export interface SheetsConfig {
  spreadsheetId: string;
  serviceAccountEmail: string;
  serviceAccountPrivateKey: string;
}

/** Biến môi trường nào đang thiếu (để báo lỗi đúng chỗ). */
function missingEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env.GOOGLE_SHEETS_SPREADSHEET_ID) {
    missing.push('GOOGLE_SHEETS_SPREADSHEET_ID');
  }
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL) {
    missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  }
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY) {
    missing.push('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  }
  return missing;
}

/**
 * Đọc cấu hình Sheets từ biến môi trường.
 * Trả `null` khi chưa cấu hình (thiếu bất kỳ biến nào) — app chạy tiếp
 * ở chế độ "chưa cấu hình" thay vì crash.
 */
export function getSheetsConfig(): SheetsConfig | null {
  if (missingEnvVars().length > 0) return null;
  const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY as string;
  return {
    spreadsheetId: process.env.GOOGLE_SHEETS_SPREADSHEET_ID as string,
    serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL as string,
    // Private key trong .env thường lưu dạng một dòng với "\\n" (2 ký tự).
    // Đổi thành ký tự xuống dòng thật thì Google Auth mới nhận.
    serviceAccountPrivateKey: rawKey.includes('\\n')
      ? rawKey.replace(/\\n/g, '\n')
      : rawKey,
  };
}

/** Sinh id mới cho bản ghi. */
export function generateId(): string {
  return globalThis.crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

/** Bọc lỗi Google API / lỗi hệ thống thành thông báo tiếng Việt rõ ràng. */
export function toVietnameseError(error: unknown, context: string): Error {
  if (error instanceof Error && error.message.startsWith('Lỗi Google Sheets:')) {
    return error; // Đã là lỗi tiếng Việt rõ ràng thì giữ nguyên.
  }
  const raw = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: number | string })?.code;
  const status = (error as { status?: number })?.status;
  const httpCode = typeof code === 'number' ? code : status;

  if (httpCode === 404 || /not found/i.test(raw)) {
    return new Error(
      `Lỗi Google Sheets: ${context} — không tìm thấy spreadsheet hoặc tab. Kiểm tra lại GOOGLE_SHEETS_SPREADSHEET_ID và quyền chia sẻ (xem docs/database-sheets.md).`,
    );
  }
  if (httpCode === 403 || /permission|forbidden|PERMISSION_DENIED/i.test(raw)) {
    return new Error(
      `Lỗi Google Sheets: ${context} — service account không có quyền truy cập spreadsheet. Hãy share spreadsheet cho email service account với quyền Người chỉnh sửa (xem docs/database-sheets.md).`,
    );
  }
  if (httpCode === 401 || /unauthenticated|invalid_grant|invalid credentials/i.test(raw)) {
    return new Error(
      `Lỗi Google Sheets: ${context} — xác thực service account thất bại. Kiểm tra lại GOOGLE_SERVICE_ACCOUNT_EMAIL và GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.`,
    );
  }
  if (httpCode === 429 || /quota|rate ?limit|RESOURCE_EXHAUSTED/i.test(raw)) {
    return new Error(
      `Lỗi Google Sheets: ${context} — đã vượt quota Google Sheets API (mặc định 300 lần đọc / 60 lần ghi mỗi phút). Thử lại sau ít phút.`,
    );
  }
  if (httpCode === 400 || /invalid/i.test(raw)) {
    return new Error(`Lỗi Google Sheets: ${context} — yêu cầu không hợp lệ: ${raw}`);
  }
  return new Error(`Lỗi Google Sheets: ${context} — ${raw}`);
}

/* ------------------------------------------------------------------ */
/* Map dòng Sheet (mảng chuỗi) <-> bản ghi. Dòng thiếu cột được chèn   */
/* chuỗi rỗng cho đủ cột; dòng không có id thì bỏ qua (trả null).      */
/* Các hàm này là hàm thuần nên test được mà không cần gọi Google API. */
/* ------------------------------------------------------------------ */

/** Chèn `''` cho đủ `length` cột (dòng Sheet có thể ngắn hơn header). */
export function padRow(row: unknown[], length: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < length; i++) {
    const cell = row[i];
    out.push(cell === undefined || cell === null ? '' : String(cell));
  }
  return out;
}

function isValidRole(value: string): value is Role {
  return value === 'ADMIN' || value === 'USER';
}

function isValidMessageRole(value: string): value is ChatMessageRole {
  return (
    value === 'user' || value === 'assistant' || value === 'system' || value === 'tool'
  );
}

export function rowToUser(row: unknown[]): UserRecord | null {
  const [id, email, name, role, createdAt] = padRow(row, 5);
  if (!id) return null;
  return {
    id,
    email,
    name: name || undefined,
    role: isValidRole(role) ? role : 'USER',
    createdAt: createdAt || '',
  };
}

export function userToRow(record: UserRecord): string[] {
  return [record.id, record.email, record.name ?? '', record.role, record.createdAt];
}

export function rowToProject(row: unknown[]): ProjectRecord | null {
  const [id, userId, name, description, createdAt, updatedAt] = padRow(row, 6);
  if (!id) return null;
  return {
    id,
    userId,
    name,
    description: description || undefined,
    createdAt: createdAt || '',
    updatedAt: updatedAt || '',
  };
}

export function projectToRow(record: ProjectRecord): string[] {
  return [
    record.id,
    record.userId,
    record.name,
    record.description ?? '',
    record.createdAt,
    record.updatedAt,
  ];
}

export function rowToChat(row: unknown[]): ChatRecord | null {
  const [id, userId, title, model, createdAt, updatedAt] = padRow(row, 6);
  if (!id) return null;
  return {
    id,
    userId,
    title,
    model,
    createdAt: createdAt || '',
    updatedAt: updatedAt || '',
  };
}

export function chatToRow(record: ChatRecord): string[] {
  return [
    record.id,
    record.userId,
    record.title,
    record.model,
    record.createdAt,
    record.updatedAt,
  ];
}

export function rowToChatMessage(row: unknown[]): ChatMessageRecord | null {
  const [id, chatId, role, content, createdAt] = padRow(row, 5);
  if (!id) return null;
  if (!isValidMessageRole(role)) return null; // Dòng role lạ: bỏ qua, không đoán.
  return { id, chatId, role, content, createdAt: createdAt || '' };
}

export function chatMessageToRow(record: ChatMessageRecord): string[] {
  return [record.id, record.chatId, record.role, record.content, record.createdAt];
}

export function rowToDocument(row: unknown[]): DocumentRecord | null {
  const [id, userId, title, source, createdAt] = padRow(row, 5);
  if (!id) return null;
  return { id, userId, title, source, createdAt: createdAt || '' };
}

export function documentToRow(record: DocumentRecord): string[] {
  return [record.id, record.userId, record.title, record.source, record.createdAt];
}

export function rowToEmbedding(row: unknown[]): EmbeddingRecord | null {
  const [id, documentId, chunkText, embeddingJson, createdAt] = padRow(row, 5);
  if (!id) return null;
  return { id, documentId, chunkText, embeddingJson, createdAt: createdAt || '' };
}

export function embeddingToRow(record: EmbeddingRecord): string[] {
  return [
    record.id,
    record.documentId,
    record.chunkText,
    record.embeddingJson,
    record.createdAt,
  ];
}

/** Chuỗi JSON -> mảng số; trả `null` khi JSON hỏng hoặc không phải mảng số. */
export function parseEmbeddingJson(embeddingJson: string): number[] | null {
  try {
    const parsed: unknown = JSON.parse(embeddingJson);
    if (!Array.isArray(parsed)) return null;
    if (parsed.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return null;
    return parsed as number[];
  } catch {
    return null;
  }
}

export function rowToSetting(row: unknown[]): SettingRecord | null {
  const [userId, key, value] = padRow(row, 4);
  if (!userId || !key) return null;
  return { userId, key, value };
}

export function settingToRow(record: SettingRecord): string[] {
  return [record.userId, record.key, record.value, nowIso()];
}

/* ------------------------------------------------------------------ */
/* Adapter chính                                                       */
/* ------------------------------------------------------------------ */

/** Lưu trữ embedding — phần đọc/ghi tab `embeddings` mà RAG dùng tới. */
export interface EmbeddingStore {
  listEmbeddings(): Promise<EmbeddingRecord[]>;
  addEmbeddings(
    records: Array<Omit<EmbeddingRecord, 'id' | 'createdAt'>>,
  ): Promise<EmbeddingRecord[]>;
  /**
   * Thay toàn bộ embedding của một document bằng danh sách mới
   * (dùng khi index lại: tránh trùng lặp khi chạy `indexDocument` lần 2).
   */
  replaceEmbeddingsForDocument(
    documentId: string,
    records: Array<Omit<EmbeddingRecord, 'id' | 'createdAt' | 'documentId'>>,
  ): Promise<EmbeddingRecord[]>;
}

export class SheetsDbAdapter implements DbAdapter, EmbeddingStore {
  private readonly config: SheetsConfig;
  private sheetsClient: sheets_v4.Sheets | null = null;
  private sheetsClientPromise: Promise<sheets_v4.Sheets> | null = null;
  private tabsReady = false;
  private tabsReadyPromise: Promise<void> | null = null;

  constructor(config?: SheetsConfig) {
    const resolved = config ?? getSheetsConfig();
    if (!resolved) {
      const missing = missingEnvVars();
      throw new Error(
        `Lỗi Google Sheets: chưa cấu hình database. Thiếu biến môi trường: ${missing.join(', ')}. ` +
          `Xem hướng dẫn trong docs/database-sheets.md.`,
      );
    }
    this.config = resolved;
  }

  getStatus(): AdapterConfig {
    return {
      status: 'configured',
      reason: `Google Sheets đã cấu hình (spreadsheet ${this.config.spreadsheetId}).`,
      docsUrl: '/docs/database-sheets.md',
    };
  }

  /* ------------------------- Client + tab ------------------------- */

  /** Client Sheets API v4 (tạo lười, dùng chung một lần cho mọi lần gọi). */
  private async client(): Promise<sheets_v4.Sheets> {
    if (this.sheetsClient) return this.sheetsClient;
    if (!this.sheetsClientPromise) {
      this.sheetsClientPromise = (async () => {
        const { google } = await import('googleapis');
        const auth = new google.auth.GoogleAuth({
          credentials: {
            client_email: this.config.serviceAccountEmail,
            private_key: this.config.serviceAccountPrivateKey,
          },
          scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });
        const sheets = google.sheets({ version: 'v4', auth });
        // Kiểm tra ngay quyền truy cập: lỗi 404/403 ở đây báo rõ từ đầu.
        try {
          await sheets.spreadsheets.get({
            spreadsheetId: this.config.spreadsheetId,
            fields: 'sheets.properties.title',
          });
        } catch (error) {
          throw toVietnameseError(error, 'kiểm tra quyền truy cập spreadsheet');
        }
        this.sheetsClient = sheets;
        return sheets;
      })();
      // Lỗi thì cho phép thử lại lần sau thay vì kẹt promise lỗi mãi.
      this.sheetsClientPromise.catch(() => {
        this.sheetsClientPromise = null;
      });
    }
    return this.sheetsClientPromise;
  }

  /**
   * Đảm bảo đủ 7 tab kèm header. Chỉ chạy khi đã cấu hình, chạy lười trước
   * lần đọc/ghi đầu tiên, và chỉ chạy một lần trong vòng đời adapter.
   */
  async ensureTabs(): Promise<void> {
    if (this.tabsReady) return;
    if (!this.tabsReadyPromise) {
      this.tabsReadyPromise = (async () => {
        const sheets = await this.client();
        const meta = await sheets.spreadsheets.get({
          spreadsheetId: this.config.spreadsheetId,
          fields: 'sheets.properties.title',
        });
        const existing = new Set(
          (meta.data.sheets ?? []).map(
            (s: { properties?: { title?: string | null } | null }) =>
              s.properties?.title ?? '',
          ),
        );
        const missing = SHEET_TAB_ORDER.filter((tab) => !existing.has(tab));
        if (missing.length > 0) {
          try {
            await sheets.spreadsheets.batchUpdate({
              spreadsheetId: this.config.spreadsheetId,
              requestBody: {
                requests: missing.map((title) => ({
                  addSheet: { properties: { title } },
                })),
              },
            });
          } catch (error) {
            throw toVietnameseError(error, 'tạo tab còn thiếu trong spreadsheet');
          }
        }
        // Ghi header cho tab mới tạo (tab đã có thì không đụng tới).
        for (const tab of missing) {
          await this.writeHeader(tab);
        }
        this.tabsReady = true;
      })();
      this.tabsReadyPromise.catch(() => {
        this.tabsReadyPromise = null;
      });
    }
    return this.tabsReadyPromise;
  }

  private async writeHeader(tab: string): Promise<void> {
    const sheets = await this.client();
    const headers = SHEET_TABS[tab]?.headers ?? [];
    try {
      await sheets.spreadsheets.values.update({
        spreadsheetId: this.config.spreadsheetId,
        range: `${tab}!A1`,
        valueInputOption: 'RAW',
        requestBody: { values: [headers] },
      });
    } catch (error) {
      throw toVietnameseError(error, `ghi header cho tab "${tab}"`);
    }
  }

  /* ------------------------- Đọc / ghi thô ------------------------ */

  /**
   * Đọc toàn bộ tab, trả về các dòng dữ liệu (đã bỏ dòng header).
   * Đây là thao tác đọc duy nhất của adapter: Sheets không có truy vấn
   * theo điều kiện nên mọi hàm `list*` đều đọc hết tab rồi lọc phía server.
   */
  async readTabRows(tab: string): Promise<string[][]> {
    await this.ensureTabs();
    const sheets = await this.client();
    try {
      const res = await sheets.spreadsheets.values.get({
        spreadsheetId: this.config.spreadsheetId,
        range: `${tab}!${SHEET_LIMITS.READ_RANGE_COLUMNS}`,
      });
      const values = (res.data.values ?? []) as unknown[][];
      if (values.length === 0) return [];
      return values.slice(1).map((row) => padRow(row, SHEET_TABS[tab]?.headers.length ?? 0));
    } catch (error) {
      throw toVietnameseError(error, `đọc tab "${tab}"`);
    }
  }

  /** Thêm nhiều dòng vào cuối tab trong một lần gọi API. */
  async appendTabRows(tab: string, rows: string[][]): Promise<void> {
    if (rows.length === 0) return;
    await this.ensureTabs();
    const sheets = await this.client();
    try {
      await sheets.spreadsheets.values.append({
        spreadsheetId: this.config.spreadsheetId,
        range: `${tab}!A1`,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: rows },
      });
    } catch (error) {
      throw toVietnameseError(error, `ghi thêm vào tab "${tab}"`);
    }
  }

  /**
   * Cập nhật một dòng theo `id` (cột A). Tìm số dòng bằng cách đọc toàn tab
   * rồi ghi đè đúng dòng đó — không bao giờ ghi theo số dòng đoán trước.
   * Trả `false` khi không tìm thấy dòng.
   */
  async updateRowById(tab: string, id: string, row: string[]): Promise<boolean> {
    const rows = await this.readTabRows(tab);
    const index = rows.findIndex((r) => r[0] === id);
    if (index === -1) return false;
    const sheetRow = index + 2; // +1 header, +1 vì Sheet đếm từ 1.
    const sheets = await this.client();
    try {
      await sheets.spreadsheets.values.update({
        spreadsheetId: this.config.spreadsheetId,
        range: `${tab}!A${sheetRow}`,
        valueInputOption: 'RAW',
        requestBody: { values: [row] },
      });
      return true;
    } catch (error) {
      throw toVietnameseError(error, `cập nhật dòng "${id}" trong tab "${tab}"`);
    }
  }

  /** Xóa toàn bộ dòng dữ liệu của tab (giữ lại header). */
  async clearTabData(tab: string): Promise<void> {
    await this.ensureTabs();
    const sheets = await this.client();
    try {
      await sheets.spreadsheets.values.clear({
        spreadsheetId: this.config.spreadsheetId,
        range: `${tab}!A2:Z`,
      });
    } catch (error) {
      throw toVietnameseError(error, `xóa dữ liệu tab "${tab}"`);
    }
  }

  /* ------------------------- Chats ------------------------- */

  async listChats(userId: string): Promise<ChatRecord[]> {
    const rows = await this.readTabRows('chats');
    return rows
      .map(rowToChat)
      .filter((r): r is ChatRecord => r !== null && r.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createChat(
    userId: string,
    input: { title: string; model: string },
  ): Promise<ChatRecord> {
    const now = nowIso();
    const record: ChatRecord = {
      id: generateId(),
      userId,
      title: input.title,
      model: input.model,
      createdAt: now,
      updatedAt: now,
    };
    await this.appendTabRows('chats', [chatToRow(record)]);
    return record;
  }

  async getChatMessages(chatId: string): Promise<ChatMessageRecord[]> {
    const rows = await this.readTabRows('messages');
    return rows
      .map(rowToChatMessage)
      .filter((r): r is ChatMessageRecord => r !== null && r.chatId === chatId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async addChatMessage(
    chatId: string,
    input: { role: ChatMessageRole; content: string },
  ): Promise<ChatMessageRecord> {
    if (input.content.length > SHEET_LIMITS.MAX_CELL_CHARS) {
      throw new Error(
        `Lỗi Google Sheets: nội dung tin nhắn dài ${input.content.length} ký tự, vượt giới hạn ${SHEET_LIMITS.MAX_CELL_CHARS} ký tự của một ô Google Sheets.`,
      );
    }
    const record: ChatMessageRecord = {
      id: generateId(),
      chatId,
      role: input.role,
      content: input.content,
      createdAt: nowIso(),
    };
    await this.appendTabRows('messages', [chatMessageToRow(record)]);
    // Cập nhật `updatedAt` của chat để danh sách chat sắp xếp theo hoạt động mới nhất.
    const chats = await this.readTabRows('chats');
    const chatRow = chats.find((r) => r[0] === chatId);
    if (chatRow) {
      const chat = rowToChat(chatRow);
      if (chat) {
        chat.updatedAt = record.createdAt;
        await this.updateRowById('chats', chatId, chatToRow(chat));
      }
    }
    return record;
  }

  /* ------------------------- Projects ------------------------- */

  async listProjects(userId: string): Promise<ProjectRecord[]> {
    const rows = await this.readTabRows('projects');
    return rows
      .map(rowToProject)
      .filter((r): r is ProjectRecord => r !== null && r.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async createProject(
    userId: string,
    input: { name: string; description?: string },
  ): Promise<ProjectRecord> {
    const now = nowIso();
    const record: ProjectRecord = {
      id: generateId(),
      userId,
      name: input.name,
      description: input.description,
      createdAt: now,
      updatedAt: now,
    };
    await this.appendTabRows('projects', [projectToRow(record)]);
    return record;
  }

  /* ------------------------- Documents ------------------------- */

  async listDocuments(userId: string): Promise<DocumentRecord[]> {
    const rows = await this.readTabRows('documents');
    return rows
      .map(rowToDocument)
      .filter((r): r is DocumentRecord => r !== null && r.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /* ------------------------- Users ------------------------- */

  async upsertUser(input: {
    email: string;
    name?: string;
    role: Role;
  }): Promise<UserRecord> {
    const rows = await this.readTabRows('users');
    const existing = rows.map(rowToUser).find((r) => r !== null && r.email === input.email);
    if (existing) {
      const updated: UserRecord = {
        ...existing,
        name: input.name ?? existing.name,
        role: input.role,
      };
      await this.updateRowById('users', existing.id, userToRow(updated));
      return updated;
    }
    const record: UserRecord = {
      id: generateId(),
      email: input.email,
      name: input.name,
      role: input.role,
      createdAt: nowIso(),
    };
    await this.appendTabRows('users', [userToRow(record)]);
    return record;
  }

  /* ------------------------- Settings ------------------------- */

  async getSetting(userId: string, key: string): Promise<string | null> {
    const rows = await this.readTabRows('settings');
    const found = rows
      .map(rowToSetting)
      .find((r) => r !== null && r.userId === userId && r.key === key);
    return found ? found.value : null;
  }

  async setSetting(userId: string, key: string, value: string): Promise<void> {
    const rows = await this.readTabRows('settings');
    const index = rows.findIndex((r) => r[0] === userId && r[1] === key);
    const record: SettingRecord = { userId, key, value };
    if (index === -1) {
      await this.appendTabRows('settings', [settingToRow(record)]);
      return;
    }
    const sheetRow = index + 2;
    const sheets = await this.client();
    try {
      await sheets.spreadsheets.values.update({
        spreadsheetId: this.config.spreadsheetId,
        range: `settings!A${sheetRow}`,
        valueInputOption: 'RAW',
        requestBody: { values: [settingToRow(record)] },
      });
    } catch (error) {
      throw toVietnameseError(error, `lưu cài đặt "${key}"`);
    }
  }

  /* ------------------------- Embeddings (cho RAG) ------------------------- */

  async listEmbeddings(): Promise<EmbeddingRecord[]> {
    const rows = await this.readTabRows('embeddings');
    return rows
      .map(rowToEmbedding)
      .filter((r): r is EmbeddingRecord => r !== null);
  }

  async addEmbeddings(
    records: Array<Omit<EmbeddingRecord, 'id' | 'createdAt'>>,
  ): Promise<EmbeddingRecord[]> {
    const now = nowIso();
    const full: EmbeddingRecord[] = records.map((r) => ({
      ...r,
      id: generateId(),
      createdAt: now,
    }));
    await this.appendTabRows(
      'embeddings',
      full.map(embeddingToRow),
    );
    return full;
  }

  async replaceEmbeddingsForDocument(
    documentId: string,
    records: Array<Omit<EmbeddingRecord, 'id' | 'createdAt' | 'documentId'>>,
  ): Promise<EmbeddingRecord[]> {
    const all = await this.listEmbeddings();
    const kept = all.filter((r) => r.documentId !== documentId);
    const now = nowIso();
    const fresh: EmbeddingRecord[] = records.map((r) => ({
      ...r,
      documentId,
      id: generateId(),
      createdAt: now,
    }));
    // Viết lại toàn bộ tab: xóa dữ liệu cũ rồi append lại (giữ header).
    await this.clearTabData('embeddings');
    const rows = [...kept, ...fresh].map(embeddingToRow);
    await this.appendTabRows('embeddings', rows);
    return fresh;
  }
}
