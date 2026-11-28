# Setup: Triển khai Vercel (trong tương lai)

> **Thực hiện lúc triển khai, không phải trong repo.** SuperRepo là khung mẫu: repo chưa gắn với bất kỳ Vercel Project hay domain nào, và chưa cấu hình sẵn biến môi trường nào cho deployment. Các bước dưới đây chỉ làm **khi triển khai** — tạo project và khai báo biến môi trường trực tiếp trên Vercel Dashboard, không đưa secret vào repo.
>
> ⛔ **Chưa thực hiện ở Giai đoạn 1.** Tài liệu này chỉ ghi trước các bước để làm sau (dự kiến Giai đoạn 4). **Chưa tạo Vercel Project, chưa deploy, chưa kết nối domain.** Khi nào bắt đầu deploy, làm theo đúng các bước dưới đây và cập nhật lại tài liệu này theo thực tế.

## 1. Chuẩn bị trước khi deploy

- [ ] Code Giai đoạn 1 đã chạy local ổn định (`npm run dev`, `npm run build` đều pass).
- [ ] Repo đã push lên GitHub (repo `QuanLHK-FSC-HAG/SuperRepo`).
- [ ] Đã có Google OAuth Client ID/Secret (xem [google-oauth.md](google-oauth.md)) và Service Account + spreadsheet (xem [google-drive-sheets.md](google-drive-sheets.md)).
- [ ] Không có secret thật nào trong repo (kiểm tra: không có file `.env.local`, không có key JSON Service Account, không có token trong code).

## 2. Tạo Vercel Project

1. Mở [Vercel Dashboard](https://vercel.com/dashboard) → **Add New → Project**.
2. **Import Git Repository** → chọn repo `QuanLHK-FSC-HAG/SuperRepo`.
3. **Framework Preset:** Vercel tự nhận `Next.js` — giữ nguyên.
4. **Root Directory:** thư mục gốc của repo (mặc định).
5. **Node.js Version:** chọn **22.x** (bắt buộc — Vercel AI SDK 7 yêu cầu Node ≥ 22; xem [ARCHITECTURE.md](../../ARCHITECTURE.md)). Kiểm tra trong **Settings → General → Node.js Version** sau khi tạo project.
6. Bấm **Deploy** lần đầu (hoặc **Skip** để khai báo biến môi trường trước — nên khai báo biến trước, xem bước 3).

## 3. Khai báo biến môi trường trên Vercel

Vào **Project → Settings → Environment Variables**, thêm từng biến (chọn scope **Production**; thêm cả **Preview** nếu muốn test trên bản preview):

| Biến | Giá trị |
|---|---|
| `NEXTAUTH_SECRET` | Chuỗi ngẫu nhiên sinh bằng `openssl rand -base64 32` (nên sinh mới, khác với bản local) |
| `NEXTAUTH_URL` | `https://<ten-project>.vercel.app` (domain Vercel sau khi tạo project) |
| `GOOGLE_CLIENT_ID` | OAuth Client ID (dùng chung với local) |
| `GOOGLE_CLIENT_SECRET` | OAuth Client Secret |
| `ADMIN_EMAILS` | Danh sách email ADMIN, phân tách bằng dấu phẩy |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | ID spreadsheet database |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Email Service Account |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Private key (giữ nguyên `\n`, paste cả chuỗi trong một giá trị) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Key Gemini free tier (nếu dùng) |
| `OPENROUTER_API_KEY` | Key OpenRouter (nếu dùng) |
| `MEM0_API_KEY` / `OPENCODE_SERVER_URL` / `GPT_RESEARCHER_API_URL` / `MARKITDOWN_WORKER_URL` | Chỉ thêm khi adapter tương ứng đã có hạ tầng thật; để trống = hiện "chưa cấu hình" |
| `GITHUB_TOKEN` | Token GitHub (chỉ đọc repo, module Coding); chỉ thêm khi cần xem repo riêng tư hoặc tìm code — repo public xem được không cần token |
| `MEM0_OSS_ENABLED` | `true` = bật Memory qua Mem0 OSS tự host (thay cho `MEM0_API_KEY`); kèm `MEM0_OSS_LLM_PROVIDER` / `MEM0_OSS_EMBEDDER_PROVIDER` (`gemini` hoặc `ollama`) — chỉ thêm khi dùng Mem0 OSS |

> ⚠️ **Không commit secret.** Biến môi trường chỉ khai báo trên dashboard Vercel, không đưa vào repo, không đưa vào file `.env` nào rồi push lên GitHub.

## 4. Redirect URI OAuth cho domain Vercel

Sau khi có domain Vercel (ví dụ `https://superrepo.vercel.app`):

1. Mở [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials** → mở OAuth Client ID của SuperRepo.
2. Thêm vào **Authorized JavaScript origins**: `https://<ten-project>.vercel.app`
3. Thêm vào **Authorized redirect URIs**: `https://<ten-project>.vercel.app/api/auth/callback/google`
4. Cập nhật `NEXTAUTH_URL` trên Vercel thành đúng domain này (bước 3).
5. Deploy lại (Vercel tự deploy lại khi biến môi trường đổi, hoặc bấm **Redeploy**).
6. Kiểm tra đăng nhập Google trên domain Vercel.

Lưu ý: nếu sau này gắn **custom domain** (ví dụ `superrepo.example.com`), lặp lại bước này cho domain mới (cả origins, redirect URI và `NEXTAUTH_URL`).

## 5. Kiểm tra sau deploy

- [ ] Trang chủ/dashboard mở được trên domain Vercel
- [ ] Đăng nhập Google thành công trên domain Vercel
- [ ] Chat với model free chạy được (streaming)
- [ ] Chat mới được lưu vào spreadsheet (tab `chats`/`messages`)
- [ ] Các module chưa cấu hình hiện đúng "chưa cấu hình", không lỗi 500
- [ ] Build log không có cảnh báo Node version (phải là Node 22.x)

## 6. Lưu ý

- **Vercel Postgres đã ngừng** (tháng 12/2024) — SuperRepo không dùng Postgres; database là Google Sheets nên không cần tạo database trên Vercel.
- **Hàm serverless có giới hạn thời gian chạy** — các adapter gọi worker ngoài (GPT Researcher, MarkItDown) cần worker phản hồi trong giới hạn timeout của Vercel; tác vụ nghiên cứu dài nên chạy bất đồng bộ (tạo task → poll trạng thái) thay vì chờ response trực tiếp.
- **MarkItDown / GPT Researcher / OpenCode server không chạy trên Vercel** — các adapter này luôn ở trạng thái `not-configured` hoặc `unsupported-on-vercel` cho tới khi có worker/server ngoài.
- Mỗi lần đổi biến môi trường trên Vercel phải **Redeploy** để có hiệu lực.
