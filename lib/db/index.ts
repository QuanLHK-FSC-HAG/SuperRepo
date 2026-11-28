/**
 * Điểm vào duy nhất để lấy database trong app.
 *
 * `getDb()` là lazy singleton: lần đầu gọi mới đọc biến môi trường và tạo
 * `SheetsDbAdapter`. Khi chưa cấu hình (thiếu `GOOGLE_SHEETS_SPREADSHEET_ID`
 * hoặc service account) thì trả `null` — code gọi phải xử lý trường hợp này
 * bằng cách hiển thị "chưa cấu hình", không được crash.
 *
 * Ví dụ dùng trong route handler / server action:
 * ```ts
 * import { getDb } from '@/lib/db';
 *
 * const db = getDb();
 * if (!db) {
 *   return Response.json(
 *     { error: 'Database chưa cấu hình. Xem docs/database-sheets.md.' },
 *     { status: 503 },
 *   );
 * }
 * const chats = await db.listChats(session.user.email);
 * ```
 */

import { SheetsDbAdapter, getSheetsConfig } from './sheets';
import type { DbAdapter } from './types';

export * from './types';
export { getSheetsConfig, SheetsDbAdapter } from './sheets';
export * from './schema';

/** `undefined` = chưa khởi tạo; `null` = đã kiểm tra và thấy chưa cấu hình. */
let dbInstance: DbAdapter | null | undefined;

export function getDb(): DbAdapter | null {
  if (dbInstance !== undefined) return dbInstance;
  if (!getSheetsConfig()) {
    dbInstance = null;
    return null;
  }
  try {
    dbInstance = new SheetsDbAdapter();
  } catch {
    // Cấu hình có nhưng không hợp lệ (vd: private key sai định dạng):
    // coi như chưa cấu hình để app vẫn chạy, lỗi chi tiết sẽ hiện khi
    // ai đó khởi tạo adapter trực tiếp.
    dbInstance = null;
  }
  return dbInstance;
}
