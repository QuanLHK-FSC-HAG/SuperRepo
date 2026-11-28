# Database bằng Google Sheets — SuperRepo (Giai đoạn 1)

> Quyết định Giai đoạn 1: database của SuperRepo là **Google Sheets**, thay cho
> Vercel Postgres / Neon / Drizzle / pgvector. Một spreadsheet làm kho dữ liệu
> chính. Không có database thật thì app vẫn chạy (chat + BYOK), chỉ các tính
> năng cần lưu trữ mới hiện "chưa cấu hình".

## 1. Schema — các tab và cột

Dòng 1 của mỗi tab là header (tên cột), các dòng sau là bản ghi. Cột `id` là
UUID do adapter tự sinh. Mọi mốc thời gian lưu dạng chuỗi ISO 8601.

| Tab | Cột (theo đúng thứ tự) | Ghi chú |
|---|---|---|
| `users` | `id`, `email`, `name`, `role`, `createdAt` | `email` là định danh chính — `userId` ở các tab khác chính là email. `role` chỉ nhận `ADMIN` / `USER`. |
| `projects` | `id`, `userId`, `name`, `description`, `createdAt`, `updatedAt` | Project của user. |
| `chats` | `id`, `userId`, `title`, `model`, `createdAt`, `updatedAt` | `model` là id model đã dùng. `updatedAt` đổi mỗi khi có tin nhắn mới. |
| `messages` | `id`, `chatId`, `role`, `content`, `createdAt` | `role` chỉ nhận `user` / `assistant` / `system` / `tool`. |
| `documents` | `id`, `userId`, `title`, `source`, `createdAt` | Chỉ metadata. Nội dung file thật ở Google Drive / phía client, không lưu vào Sheet. |
| `embeddings` | `id`, `documentId`, `chunkText`, `embeddingJson`, `createdAt` | Một dòng = một chunk đã nhúng vector. `embeddingJson` là chuỗi JSON của mảng số (768 chiều với `text-embedding-004`, ~7.000 ký tự). |
| `settings` | `userId`, `key`, `value`, `updatedAt` | Khóa chính là cặp (`userId`, `key`). Không có cột `id` riêng. `value` lưu dạng chuỗi (JSON thì `stringify` trước). |

Định nghĩa đầy đủ bằng code: `lib/db/schema.ts` (`SHEET_TABS`, `SHEET_LIMITS`).
Kiểu TypeScript tương ứng: `lib/db/types.ts`. Code đọc/ghi: `lib/db/sheets.ts`.

## 2. Tạo spreadsheet và cấp quyền (làm một lần)

### Bước 1 — Tạo spreadsheet mới

1. Vào [Google Sheets](https://sheets.google.com) → tạo bảng tính trống, đặt tên
   ví dụ `SuperRepo Database`.
2. Lấy **Spreadsheet ID** từ URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`
   → phần `<SPREADSHEET_ID>` chính là id cần dùng.
3. Không cần tạo tab bằng tay: adapter tự tạo đủ 7 tab kèm header khi chạy lần
   đầu (`ensureTabs()` trong `lib/db/sheets.ts`). Nhưng nếu muốn tạo tay thì
   tạo đúng 7 tab với đúng tên và header như bảng ở mục 1.

### Bước 2 — Tạo Service Account

1. Vào [Google Cloud Console](https://console.cloud.google.com) → tạo (hoặc chọn)
   project, ví dụ `superrepo`.
2. **APIs & Services → Library** → tìm **Google Sheets API** → bấm **Enable**.
3. **APIs & Services → Credentials → Create Credentials → Service account** →
   đặt tên, ví dụ `superrepo-sheets` → **Create**.
4. Mở service account vừa tạo → tab **Keys → Add Key → Create new key → JSON** →
   tải file JSON về. Trong file có 2 trường quan trọng:
   - `client_email`: dạng `...@....iam.gserviceaccount.com`
   - `private_key`: bắt đầu bằng `-----BEGIN PRIVATE KEY-----`

> **Bảo mật:** file JSON này là khóa truy cập database — không commit lên Git,
> không gửi qua chat, không để vào repo. Chỉ dùng để điền biến môi trường ở
> bước 4 rồi xóa file sau khi xong (hoặc cất vào nơi an toàn).

### Bước 3 — Share spreadsheet cho service account

1. Mở spreadsheet → nút **Share** → dán `client_email` ở bước 2.
2. Quyền: **Editor** (Người chỉnh sửa) — adapter cần ghi tab, không chỉ đọc.
3. Bỏ tick "Notify people" (service account không đọc mail) → **Share**.

> Nếu quên bước này, mọi lần gọi API sẽ lỗi `403` và adapter báo:
> "service account không có quyền truy cập spreadsheet".

### Bước 4 — Biến môi trường

Thêm vào `.env.local` (file này đã nằm trong `.gitignore`, không commit):

```bash
# Database Google Sheets
GOOGLE_SHEETS_SPREADSHEET_ID=<id lấy ở bước 1>
GOOGLE_SERVICE_ACCOUNT_EMAIL=<client_email lấy ở bước 2>
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...==\n-----END PRIVATE KEY-----\n"
```

Lưu ý về private key:

- Trong `.env.local`, key phải nằm trên **một dòng**, các chỗ xuống dòng viết
  thành `\n` (backslash + n). Code tự đổi `\n` thành ký tự xuống dòng thật
  trước khi xác thực (`getSheetsConfig()` trong `lib/db/sheets.ts`).
- Nếu dùng Vercel dashboard để nhập biến: dán nguyên key nhiều dòng vào ô
  value, **không** cần `\n` — code vẫn nhận vì nó chỉ đổi khi thấy `\\n`.
- Dấu `"` bao quanh giá trị trong `.env.local` là bắt buộc khi key chứa
  khoảng trắng/xuống dòng.

Kiểm tra nhanh sau khi điền: khởi động app, gọi `getDb()` — nếu trả về
adapter (không phải `null`) và `getStatus()` báo `configured` là xong.

### Biến cho embedding (RAG) — tùy chọn

```bash
# Embedding Gemini free tier (model text-embedding-004, 768 chiều)
GOOGLE_GENERATIVE_AI_API_KEY=<key Google AI Studio>
```

Không có key này thì `embedText()` trả `null` và RAG báo `not-configured` —
app vẫn chạy, chỉ không index/tìm kiếm được. **Không giả embedding.**

## 3. Cách code dùng adapter

```ts
import { getDb } from '@/lib/db';
import { getRag } from '@/lib/rag';
import { embedText } from '@/lib/rag/embed';

// Database — trả null khi chưa cấu hình.
const db = getDb();
if (!db) {
  // Hiện "chưa cấu hình" cho người dùng, xem docs/database-sheets.md.
}
const chats = await db.listChats('thay@vd.com');
const chat = await db.createChat('thay@vd.com', { title: 'Chat mới', model: 'google/gemini-2.5-flash' });
await db.addChatMessage(chat.id, { role: 'user', content: 'Xin chào' });

// RAG nhẹ — index rồi tìm.
const rag = getRag();
const vector = await embedText('nội dung chunk'); // null nếu chưa có key
if (rag && vector) {
  await rag.indexDocument('doc-123', [{ text: 'nội dung chunk', embedding: vector }]);
  const top = await rag.search(vector, 5); // [{ chunk, score }]
}
```

## 4. Giới hạn đã biết — đọc trước khi thiết kế tính năng mới

| Giới hạn | Hệ quả |
|---|---|
| Một ô tối đa **50.000 ký tự** | Tin nhắn / chunk quá dài sẽ bị từ chối khi ghi (`addChatMessage` ném lỗi rõ ràng). Chunk RAG giữ ≤ 4.000 ký tự (`SHEET_LIMITS.MAX_CHUNK_CHARS`). Vector `text-embedding-004` JSON ~7.000 ký tự nên vừa một ô. |
| **Không có index** như database thật | Mọi truy vấn đều đọc toàn bộ tab rồi lọc phía server. Tab càng lớn càng chậm. Ngưỡng thực tế: vài nghìn dòng/tab vẫn ổn; vượt ~10.000 dòng thì tìm kiếm RAG bắt đầu chậm rõ. |
| **Không có transaction / khóa ngoại / ràng buộc duy nhất** | Tính nhất quán (vd: xóa document thì xóa cả embeddings) do code tự đảm bảo. Hai lần ghi cùng lúc vào một dòng có thể ghi đè nhau (last-write-wins). |
| Quota Sheets API mặc định: **300 lần đọc / 60 lần ghi mỗi phút** cho mỗi project | Không gọi API trong vòng lặp dày; gom append thành một lần gọi. Vượt quota → lỗi 429, adapter báo rõ "đã vượt quota". |
| Ghi theo **số dòng** rất dễ lệch | Code luôn tìm dòng theo cột `id` (hoặc cặp `userId` + `key` ở tab settings) rồi mới ghi đè — không ghi theo số dòng đoán trước. Ai sửa/xóa dòng tay trên Sheet có thể làm lệch dữ liệu. |
| Không có vector DB riêng | Tìm tương tự đã có: RAG nhẹ đọc toàn bộ tab `embeddings` rồi tính cosine phía server (ngưỡng 0,3, top-5). Không dùng pgvector — repo này chọn Google Sheets làm database nên không có vector DB chuyên dụng; muốn nhanh hơn thì giảm chunk/document hoặc tách spreadsheet. |
| Dữ liệu nhạy cảm | Spreadsheet chứa toàn bộ dữ liệu app — chỉ share cho service account, không share công khai, không bật "Anyone with the link". |

## 5. Khắc phục sự cố thường gặp

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| `getDb()` trả `null`, UI báo "chưa cấu hình" | Thiếu một trong 3 biến môi trường | Kiểm tra `.env.local` đã đủ 3 biến ở mục 2 bước 4 chưa, rồi khởi động lại app. |
| Lỗi `403` / "không có quyền truy cập" | Chưa share spreadsheet cho service account | Làm lại bước 3 (quyền Editor cho đúng `client_email`). |
| Lỗi `404` / "không tìm thấy spreadsheet" | Sai `GOOGLE_SHEETS_SPREADSHEET_ID` | Copy lại id từ URL spreadsheet (phần giữa `/d/` và `/edit`). |
| Lỗi `401` / "xác thực thất bại" | Sai email hoặc private key | Kiểm tra `GOOGLE_SERVICE_ACCOUNT_EMAIL` khớp `client_email`; private key phải đủ cả dòng `BEGIN`/`END` và đã đổi `\n` đúng. |
| Lỗi `429` / "đã vượt quota" | Gọi API quá dày | Đợi vài phút rồi thử lại; kiểm tra code có gọi API trong vòng lặp không. |
| `embedText()` trả `null` | Chưa có `GOOGLE_GENERATIVE_AI_API_KEY` | Thêm key Google AI Studio (free tier) vào `.env.local`. Đây là trạng thái bình thường khi chưa cấu hình, không phải lỗi. |
| Tìm kiếm RAG chậm | Tab `embeddings` quá lớn | Giảm số chunk/document, hoặc tách spreadsheet; không có vector DB riêng trong repo này (xem hàng trên). |
