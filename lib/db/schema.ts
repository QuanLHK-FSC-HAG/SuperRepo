/**
 * Schema "database" Google Sheets cho SuperRepo (Giai đoạn 1).
 *
 * Một spreadsheet = một database. Mỗi "bảng" là một tab, dòng đầu tiên của
 * tab là header (tên cột), các dòng sau là bản ghi. Xem `lib/db/types.ts`
 * để biết kiểu TypeScript tương ứng với từng tab.
 *
 * GIỚI HẠN ĐÃ BIẾT của Google Sheets (phải ghi nhớ khi thiết kế tính năng):
 * - Một ô tối đa 50.000 ký tự. Vì vậy `chunkText` và `embeddingJson` phải
 *   ngắn: chunk văn bản chỉ vài trăm từ; vector `text-embedding-004`
 *   (768 chiều) dạng JSON dài ~7.000 ký tự nên vẫn vừa một ô.
 * - Không có index như database thật: mọi truy vấn đều đọc toàn bộ tab rồi
 *   lọc phía server. Tab càng lớn càng chậm — xem giới hạn ở `SHEET_LIMITS`.
 * - Không có transaction, khóa ngoại hay ràng buộc duy nhất. Tính nhất quán
 *   (ví dụ: xóa document thì xóa cả embeddings của nó) do code phía server
 *   tự đảm bảo, và chỉ đúng khi không có ai sửa tay trực tiếp trên Sheet.
 * - Google Sheets API có quota: mặc định 300 lần đọc / 60 lần ghi mỗi phút
 *   cho mỗi project (xem docs/database-sheets.md). Đừng gọi API trong vòng
 *   lặp dày; gom append thành một lần gọi khi có thể.
 * - Dòng bị xóa tay trên Sheet sẽ làm lệch số thứ tự — code luôn tìm dòng
 *   theo cột `id` (hoặc cặp `userId` + `key` ở tab settings), không bao giờ
 *   ghi đè theo số dòng cố định.
 */

export interface SheetTabDefinition {
  /** Tên tab trong spreadsheet (dùng làm `range` khi gọi Sheets API). */
  name: string;
  /** Header — thứ tự cột cố định, dòng 1 của tab. */
  headers: string[];
  /** Ghi chú về tab này (giới hạn, cách dùng). */
  notes: string;
}

/** Định nghĩa đầy đủ các tab của spreadsheet SuperRepo. */
export const SHEET_TABS: Record<string, SheetTabDefinition> = {
  users: {
    name: 'users',
    headers: ['id', 'email', 'name', 'role', 'createdAt'],
    notes:
      'Một dòng cho một người dùng. `email` là định danh chính (userId ở các tab khác). `role` chỉ nhận ADMIN hoặc USER.',
  },
  projects: {
    name: 'projects',
    headers: ['id', 'userId', 'name', 'description', 'createdAt', 'updatedAt'],
    notes: '`userId` là email của chủ project.',
  },
  chats: {
    name: 'chats',
    headers: ['id', 'userId', 'title', 'model', 'createdAt', 'updatedAt'],
    notes: '`model` là id model đã dùng cho đoạn chat. `updatedAt` cập nhật mỗi khi có tin nhắn mới.',
  },
  messages: {
    name: 'messages',
    headers: ['id', 'chatId', 'role', 'content', 'createdAt'],
    notes:
      '`role` chỉ nhận user | assistant | system | tool. `content` là nội dung tin nhắn — một ô tối đa 50.000 ký tự nên tin nhắn rất dài sẽ bị cắt (xem SHEET_LIMITS).',
  },
  documents: {
    name: 'documents',
    headers: ['id', 'userId', 'title', 'source', 'createdAt'],
    notes:
      'Chỉ lưu metadata tài liệu. Nội dung file thật nằm ở Google Drive hoặc phía client, không lưu vào Sheet.',
  },
  embeddings: {
    name: 'embeddings',
    headers: ['id', 'documentId', 'chunkText', 'embeddingJson', 'createdAt'],
    notes:
      'Một dòng cho một chunk văn bản đã nhúng vector. `embeddingJson` là chuỗi JSON của mảng số (768 chiều với text-embedding-004, ~7.000 ký tự). `chunkText` giữ ngắn để không vượt 50.000 ký tự/ô. RAG Giai đoạn 1 đọc toàn bộ tab này rồi tính cosine phía server — không có index vector.',
  },
  settings: {
    name: 'settings',
    headers: ['userId', 'key', 'value', 'updatedAt'],
    notes:
      'Cài đặt theo từng user, khóa chính là cặp (`userId`, `key`). Không có cột `id` riêng. `value` lưu dạng chuỗi (JSON thì stringify trước).',
  },
};

/** Thứ tự tạo tab khi khởi tạo spreadsheet mới (tab nào cũng cần có). */
export const SHEET_TAB_ORDER: string[] = [
  'users',
  'projects',
  'chats',
  'messages',
  'documents',
  'embeddings',
  'settings',
];

/** Các giới hạn thực tế của Google Sheets mà code phải tôn trọng. */
export const SHEET_LIMITS = {
  /** Số ký tự tối đa trong một ô (Google Sheets API). */
  MAX_CELL_CHARS: 50_000,
  /** Số ký tự tối đa nên dùng cho một chunk RAG (để `chunkText` + `embeddingJson` luôn vừa ô). */
  MAX_CHUNK_CHARS: 4_000,
  /** Số chiều của vector `text-embedding-004` (model embedding mặc định). */
  EMBEDDING_DIMENSIONS: 768,
  /** Ngưỡng cảnh báo: tab vượt số dòng này thì đọc toàn bộ tab bắt đầu chậm rõ rệt. */
  WARN_ROWS_PER_TAB: 10_000,
  /** Số cột tối đa Sheets API trả về trong một lần đọc `A1:Z` (đủ cho mọi tab hiện tại). */
  READ_RANGE_COLUMNS: 'A1:Z',
} as const;
