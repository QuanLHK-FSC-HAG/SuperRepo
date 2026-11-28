/**
 * Kiểu bản ghi + interface DbAdapter cho SuperRepo.
 *
 * Database = Google Sheets (quyết định Giai đoạn 1, thay cho Postgres/Neon/Drizzle).
 * Một spreadsheet làm kho dữ liệu chính, nhiều tab — xem `lib/db/schema.ts`.
 *
 * Quy ước chung:
 * - `id` là chuỗi UUID (`crypto.randomUUID()`), do adapter tự sinh.
 * - `userId` = email của người dùng (lấy từ phiên đăng nhập Google).
 * - Mọi mốc thời gian lưu dạng chuỗi ISO 8601 (`new Date().toISOString()`),
 *   vì ô trong Sheets chỉ chứa chuỗi/số, không có kiểu timestamp thật.
 * - Các hàm trả về bản ghi đã sắp xếp mới nhất trước (theo `createdAt` giảm dần),
 *   trừ `getChatMessages` trả theo thứ tự thời gian tăng dần (đọc xuôi đoạn chat).
 */

import type { AdapterConfig } from '@/lib/adapters/types';

export type Role = 'ADMIN' | 'USER';

export type ChatMessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface UserRecord {
  /** id nội bộ (UUID). `userId` ở các bảng khác chính là `email` của user này. */
  id: string;
  email: string;
  name?: string;
  role: Role;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  /** Email của chủ project. */
  userId: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatRecord {
  id: string;
  /** Email của chủ đoạn chat. */
  userId: string;
  title: string;
  /** Model đã dùng cho đoạn chat, ví dụ `google/gemini-2.5-flash`. */
  model: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  id: string;
  chatId: string;
  role: ChatMessageRole;
  content: string;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  /** Email của chủ tài liệu. */
  userId: string;
  title: string;
  /** Nguồn tài liệu: tên file upload, URL, hoặc `drive:<fileId>`. */
  source: string;
  createdAt: string;
}

export interface SettingRecord {
  /** Email của người dùng (khóa chính cùng `key`). */
  userId: string;
  key: string;
  /** Giá trị lưu dạng chuỗi (JSON thì tự `JSON.stringify` trước khi lưu). */
  value: string;
}

/** Một chunk đã nhúng vector, lưu ở tab `embeddings` (xem `lib/db/schema.ts`). */
export interface EmbeddingRecord {
  id: string;
  documentId: string;
  chunkText: string;
  /** Vector embedding lưu dạng chuỗi JSON, ví dụ `"[0.12, -0.03, ...]"`. */
  embeddingJson: string;
  createdAt: string;
}

/**
 * Interface adapter database dùng chung cho toàn app.
 * Mọi lỗi hạ tầng (thiếu cấu hình, mất quyền, spreadsheet không tồn tại...)
 * phải được triển khai ném ra `Error` với thông báo tiếng Việt rõ ràng,
 * không được crash âm thầm — xem `SheetsDbAdapter` trong `lib/db/sheets.ts`.
 */
export interface DbAdapter {
  /** Trạng thái cấu hình của adapter (để UI hiển thị "chưa cấu hình" khi cần). */
  getStatus(): AdapterConfig;

  listChats(userId: string): Promise<ChatRecord[]>;
  createChat(
    userId: string,
    input: { title: string; model: string },
  ): Promise<ChatRecord>;
  getChatMessages(chatId: string): Promise<ChatMessageRecord[]>;
  addChatMessage(
    chatId: string,
    input: { role: ChatMessageRole; content: string },
  ): Promise<ChatMessageRecord>;

  listProjects(userId: string): Promise<ProjectRecord[]>;
  createProject(
    userId: string,
    input: { name: string; description?: string },
  ): Promise<ProjectRecord>;

  listDocuments(userId: string): Promise<DocumentRecord[]>;

  /**
   * Tạo user mới theo email, hoặc cập nhật `name`/`role` nếu email đã có.
   * Lần đầu đăng nhập Google thì gọi hàm này để "đăng ký" user vào tab `users`.
   */
  upsertUser(input: {
    email: string;
    name?: string;
    role: Role;
  }): Promise<UserRecord>;

  getSetting(userId: string, key: string): Promise<string | null>;
  setSetting(userId: string, key: string, value: string): Promise<void>;
}
