# Setup: Google Drive + Google Sheets (database)

> **Thực hiện lúc triển khai, không phải trong repo.** SuperRepo là khung mẫu: repo chưa cấu hình sẵn Drive/Sheets — không có Spreadsheet ID, Service Account hay key thật nào trong repo. Các bước dưới đây chỉ làm **khi triển khai** (bật API, tạo Service Account và spreadsheet trên tài khoản Google của bạn rồi điền vào `.env.local` hoặc biến môi trường trên nền tảng deploy). Chưa làm các bước này thì app chạy bình thường nhưng không lưu được dữ liệu — các tính năng cần DB hiện "chưa cấu hình".
>
> Tài liệu này hướng dẫn bật Google Sheets API + Google Drive API, tạo Service Account, và tạo spreadsheet làm **database của SuperRepo**.
>
> ⚠️ **Không commit secret thật** vào repo. Private key của Service Account chỉ nằm trong `.env.local` (local) hoặc biến môi trường trên Vercel (sau này).

## 1. Bật API

Dùng chung Google Cloud project đã tạo ở [google-oauth.md](google-oauth.md) (nếu chưa có, làm theo bước 1 của tài liệu đó trước).

1. Mở [Google Cloud Console](https://console.cloud.google.com/) → chọn đúng project.
2. Vào **APIs & Services → Library**, tìm và bấm **Enable** cho từng API:
   - **Google Sheets API**
   - **Google Drive API**
3. Kiểm tra lại ở **APIs & Services → Enabled APIs** — phải thấy cả hai API trong danh sách.

## 2. Tạo Service Account + key JSON

Service Account là "tài khoản máy" để server của SuperRepo đọc/ghi spreadsheet mà không cần người dùng đăng nhập lại mỗi lần.

1. Vào **IAM & Admin → Service Accounts** → **+ Create Service Account**.
2. **Service account name:** ví dụ `superrepo-sheets` → **Create and Continue**.
3. **Role:** không cần gán role ở cấp project (quyền truy cập spreadsheet sẽ cấp riêng bằng cách share file, bước 3). Bấm **Continue** → **Done**.
4. Mở Service Account vừa tạo → tab **Keys** → **Add Key → Create new key** → chọn **JSON** → **Create**.
5. File JSON được tải về — **giữ cẩn thận, không commit, không gửi cho ai**. Trong file có 2 giá trị cần dùng:
   - `client_email` — ví dụ `superrepo-sheets@<project>.iam.gserviceaccount.com`
   - `private_key` — chuỗi bắt đầu bằng `-----BEGIN PRIVATE KEY-----`

## 3. Tạo spreadsheet làm database + share cho Service Account

1. Mở [Google Sheets](https://sheets.google.com/) → tạo **Blank spreadsheet** mới, đặt tên ví dụ `SuperRepo DB`.
2. Lấy **Spreadsheet ID** từ URL: `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit` — phần giữa `/d/` và `/edit`.
3. Tạo **7 tab** (sheet) với tên đúng như sau (hàng đầu tiên của mỗi tab là header — xem schema trong [ARCHITECTURE.md](../../ARCHITECTURE.md#7-schema-sheets-tóm-tắt--7-tab)):

   | Tab | Header (hàng 1) |
   |---|---|
   | `users` | id, email, name, role, createdAt |
   | `projects` | id, userId, name, description, createdAt, updatedAt |
   | `chats` | id, userId, title, model, createdAt, updatedAt |
   | `messages` | id, chatId, role, content, createdAt |
   | `documents` | id, userId, title, source, createdAt |
   | `embeddings` | id, documentId, chunkText, embeddingJson, createdAt |
   | `settings` | userId, key, value, updatedAt |

   > Danh sách này khớp `SHEET_TABS` trong `lib/db/schema.ts` (nguồn đúng duy nhất của schema). Tab `embeddings` lưu chunk + vector embedding JSON cho RAG nhẹ; tab `settings` lưu cài đặt theo user (ví dụ tác vụ Research, key `research-tasks`).

4. **Share spreadsheet cho Service Account:** bấm **Share** → dán `client_email` của Service Account (bước 2) → quyền **Editor** → **Share**.
   - Không share thì Service Account sẽ báo lỗi 403 khi đọc/ghi.
   - Chỉ share đúng spreadsheet này — Service Account không tự thấy các file khác trong Drive của bạn.

## 4. Khai báo biến môi trường

Thêm vào file `.env.local`:

```bash
# ID spreadsheet vừa tạo ở bước 3
GOOGLE_SHEETS_SPREADSHEET_ID=<spreadsheet-id>

# Email Service Account (client_email trong file JSON)
GOOGLE_SERVICE_ACCOUNT_EMAIL=superrepo-sheets@<project>.iam.gserviceaccount.com

# Private key (private_key trong file JSON) — giữ nguyên các ký tự \n trong chuỗi,
# đặt trong dấu ngoặc kép, trên MỘT dòng
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...（phần còn lại của key）...\n-----END PRIVATE KEY-----\n"
```

> Lưu ý: khi paste private key vào `.env.local`, giữ nguyên `\n` (backslash + n) như trong file JSON — không thay bằng ký tự xuống dòng thật. Code đọc key sẽ tự chuyển `\n` thành xuống dòng.

## 5. Quyền Drive — scope `drive.file`

- SuperRepo xin quyền Drive với scope **`drive.file`** (xem [google-oauth.md](google-oauth.md) về OAuth consent).
- Scope này có nghĩa: app **chỉ truy cập được file do chính app tạo, hoặc file người dùng chủ động mở/chọn qua Google Picker** — không xin quyền đọc toàn bộ Drive của người dùng.
- Khi người dùng chọn file qua Picker, app nhận quyền truy cập riêng file đó.
- Nếu sau này cần quyền rộng hơn (ví dụ tìm kiếm toàn bộ Drive), phải xin lại sự đồng ý của người dùng và cập nhật tài liệu này — không tự ý mở rộng scope.

## 6. Kiểm tra

1. Chạy `npm run dev`, đăng nhập, tạo một chat rồi gửi một tin nhắn.
2. Mở spreadsheet `SuperRepo DB` — tab `chats` phải có thêm một dòng, tab `messages` có thêm dòng tin nhắn.
3. Lỗi thường gặp:
   - `403: The caller does not have permission` — chưa share spreadsheet cho Service Account email (làm lại bước 3, kiểm tra đúng email `client_email`).
   - `404: Requested entity was not found` — sai `GOOGLE_SHEETS_SPREADSHEET_ID` (copy lại ID từ URL).
   - Lỗi private key (`invalid_grant` / `invalid private key`) — key bị mất `\n` hoặc thừa ký tự xuống dòng thật; paste lại đúng dạng một dòng trong dấu ngoặc kép.
   - `API not enabled` — chưa bật Sheets API hoặc Drive API (làm lại bước 1).

## 7. Checklist

- [ ] Đã bật Google Sheets API + Google Drive API
- [ ] Đã tạo Service Account + tải key JSON (đã cất file JSON ở nơi an toàn, không commit)
- [ ] Đã tạo spreadsheet `SuperRepo DB` với đủ 7 tab + header
- [ ] Đã share spreadsheet cho Service Account email với quyền Editor
- [ ] Đã điền đủ `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` vào `.env.local`
- [ ] Đọc/ghi thử thành công (chat mới xuất hiện trong spreadsheet)
