# Kiến trúc SuperRepo — AI Workspace tổng hợp

> Tài liệu kiến trúc Giai đoạn 1–6 (27/11/2026). Nguồn số liệu phiên bản/giấy phép: [audit-2026-11-27.md](audit-2026-11-27.md) (kiểm toán Giai đoạn 0).
>
> **Bản chất của repo:** SuperRepo là **sự tổng hợp có tổ chức các nền tảng để cung cấp công cụ xây webapp bài bản** — một bộ khung / công cụ tổng hợp (AI Workspace template), **không phải một ứng dụng đã cấu hình sẵn cho một deployment cụ thể**. Mọi cấu hình chi tiết chỉ thực hiện **khi load/triển khai** (xem mục 3.6).

## 1. Tổng quan

SuperRepo là một web app **Next.js 16 App Router** duy nhất, gom nhiều module AI vào một workspace: Chat, Documents, Research, Coding, Memory, Education (placeholder đa năng), Drive, Projects, Settings. Nguyên tắc xuyên suốt:

1. **Free-first + BYOK** — ưu tiên model miễn phí; key người dùng tự mang chỉ lưu trong phiên trình duyệt.
2. **Mọi chức năng nặng = adapter tùy chọn** với 3 trạng thái rõ ràng: `configured` / `not-configured` / `unsupported-on-vercel`. Không trạng thái nào giả lập kết quả.
3. **Không có DB vẫn chạy được** — Auth JWT + BYOK + provider free trực tiếp; DB (Google Sheets) chỉ cần khi dùng lịch sử chat, RAG, Memory, lưu trữ dự án.
4. **Một lệnh build duy nhất** `npm run build` phải chạy được khi chưa có bất kỳ key thật nào.

## 2. Stack và lý do chọn

| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Framework | Next.js 16 App Router | Khung tham chiếu `vercel/chatbot` (template v3.1.0); App Router + Server Components + Route Handlers cho API |
| UI | React 19, TypeScript, Tailwind 4, shadcn/ui | Theo template; Tailwind v4 cấu hình bằng CSS; shadcn/ui vendored qua CLI (component Radix UI) |
| AI | Vercel AI SDK 7 (`ai` 7.0.183) | API thống nhất cho mọi provider: `streamText`, `ToolLoopAgent`, tool calling; yêu cầu **Node ≥ 22** |
| Giao diện chat | @assistant-ui/react 0.15.38 (+ @assistant-ui/ai-sdk 0.0.20) | Thread/Message/Composer/ThreadList có sẵn, hỗ trợ streaming, attachment, markdown, tool-call UI |
| Auth | **Auth.js v4 stable — next-auth 4.24.15** | Xem mục 3.2: v5 vẫn là beta, v4 là bản stable |
| Database | **Google Sheets** (qua `googleapis` — Drive v3 + Sheets API) | Xem mục 3.1: thay cho Postgres/Neon |
| File | Google Drive, scope `drive.file` | Chỉ file do app tạo/mở; không xin quyền toàn bộ Drive |
| Documents nhẹ | pdfjs-dist (PDF), mammoth (DOCX), xlsx (XLSX) phía trình duyệt | Chạy client-side, không cần server, kiểm thử được ngay |
| i18n | Chuỗi tiếng Việt (`lib/i18n/`), khung đa ngôn ngữ | Giao diện tiếng Việt là yêu cầu của dự án |
| Dark/Light | next-themes | Theo template |
| Test | Vitest (unit) + Playwright (e2e, theo template) | Chạy trong CI |
| Lint | ESLint 9 + eslint-config-next | Lint + format theo chuẩn Next.js |

## 3. Các quyết định kiến trúc và lý do

### 3.1. Database = Google Sheets (thay cho Postgres/Neon)

**Quyết định đã đổi so với kiểm toán:** kiểm toán Giai đoạn 0 đề xuất Neon Postgres (qua Vercel Marketplace, kế nhiệm Vercel Postgres đã ngừng tháng 12/2024) + Drizzle ORM + pgvector. Quyết định cuối cùng của dự án là **dùng Google Sheets làm database**.

**Lý do:**
- **Không cần hạ tầng DB riêng:** chỉ cần một Google Spreadsheet + Service Account; không cần tạo tài khoản Neon, không cần migration, không cần quản lý connection string Postgres.
- **Người dùng xem/sửa dữ liệu trực tiếp:** lịch sử chat, dự án, task nằm trong các tab của spreadsheet — mở ra là thấy, sửa tay được, xuất CSV được.
- **Đồng bộ với hệ sinh thái Google:** Drive + Sheets dùng chung một Google Cloud project, chung Service Account, chung cơ chế phân quyền.
- **Đủ cho quy mô Giai đoạn 1:** dữ liệu là các bản ghi nhỏ (chat, message, document, project, task, memory); chưa cần truy vấn phức tạp hay tìm kiếm vector ở quy mô lớn.

**Đánh đổi (ghi rõ để không ảo tưởng):**
- Không có tìm kiếm vector bằng pgvector — RAG bản nhẹ tự tính cosine similarity phía server trên embedding lưu dạng JSON trong tab `embeddings` (xem mục 8); khi chưa có embedding thì hỏi đáp fallback sang tìm theo từ khóa.
- Không có transaction, không có ràng buộc khóa ngoại; code phải tự kiểm tra tính nhất quán.
- Giới hạn quota Sheets API (đọc/ghi theo phút) — cần cache và gom batch khi cần.
- Không dùng Neon / Drizzle / pgvector ở Giai đoạn 1. Nếu sau này dữ liệu lớn lên, việc chuyển sang Postgres là một giai đoạn riêng, không phải sửa lặt vặt.

### 3.2. Auth.js v4 stable thay cho v5 beta

Kiểm toán ghi nhận: `next-auth` tag `latest` vẫn là **4.24.15** (v4, ISC); Auth.js v5 nằm ở tag `beta` (**5.0.0-beta.32**), template `vercel/chatbot` dùng `5.0.0-beta.25`. Quyết định của dự án: **dùng v4 stable (4.24.15)**, không dùng v5 beta.

**Lý do:** v5 vẫn là beta — API có thể đổi nhỏ giữa các bản beta, rủi ro khi dự án cần ổn định lâu dài. v4 đã ổn định, đủ cho nhu cầu Giai đoạn 1: Google OAuth + JWT session + role. Lưu ý: v4 dùng biến `NEXTAUTH_SECRET` / `NEXTAUTH_URL` và route `app/api/auth/[...nextauth]/` (khác tên biến `AUTH_SECRET`/`AUTH_URL` của v5 trong kiểm toán — xem [docs/setup/google-oauth.md](docs/setup/google-oauth.md)).

### 3.3. Free-first + BYOK session-only

- **Provider ưu tiên free:** Gemini free tier (Google AI Studio, không cần thẻ tín dụng), OpenRouter model `:free` (giá $0), Ollama chạy local. Cả ba đều nối qua AI SDK (`@ai-sdk/google`, `@ai-sdk/openai-compatible` — cùng một gói cho OpenRouter và Ollama, chỉ đổi `baseURL` + model ID).
- **Key BYOK chỉ lưu trong phiên trình duyệt** (sessionStorage), không lưu lên server, không lưu vào Sheets. Đóng tab là mất key — người dùng nhập lại lần sau. Đây là quyết định đã chốt; không có bảng `user_keys` trong schema Sheets.
- **Model trong file cấu hình** (`lib/ai/models.ts`), không hard-code: danh sách model free + giới hạn quota của từng model. Model free đổi tên/giới hạn/biến mất theo tháng nên phải sửa được bằng một chỗ duy nhất.
- **Mặc định không fallback sang model trả phí:** khi model free hết quota (lỗi 429), UI báo rõ "đã hết quota free, thử model khác hoặc nhập key BYOK" — không tự chuyển sang model tính tiền. Người dùng chỉ được dùng model trả phí khi tự chọn rõ ràng trong Settings.

### 3.4. Adapter pattern — 3 trạng thái

Mọi module nặng tuân cùng một interface (`lib/adapters/types.ts`):

```ts
type AdapterStatus = "configured" | "not-configured" | "unsupported-on-vercel";
interface AdapterConfig { status: AdapterStatus; reason: string; docsUrl?: string; }
```

| Trạng thái | Ý nghĩa | Hành vi UI |
|---|---|---|
| `configured` | Đã có cấu hình (URL worker / API key) | Chạy thật |
| `not-configured` | Chưa có cấu hình | Hiện huy hiệu "chưa cấu hình" + link tới tài liệu setup; không giả lập kết quả |
| `unsupported-on-vercel` | Không thể chạy trên Vercel (cần Python/server/shell riêng) | Hiện rõ lý do + hướng dẫn chạy worker ngoài |

| Module | Adapter | Khi chưa cấu hình |
|---|---|---|
| Documents nâng cao | `lib/adapters/documents/markitdown.ts` → `MARKITDOWN_WORKER_URL` | Dùng bản nhẹ trình duyệt; nút "xử lý nâng cao" hiện "chưa cấu hình" |
| Research | `lib/adapters/research/gpt-researcher.ts` → `GPT_RESEARCHER_API_URL` | Tác vụ lưu vào tab `settings` (key `research-tasks`) hoặc localStorage khi chưa có DB; bấm chạy khi chưa có worker thì API trả 503 "chưa cấu hình", **không giả lập báo cáo** |
| Coding agent | `lib/adapters/coding/opencode.ts` (`@opencode-ai/sdk` 1.19.6) → `OPENCODE_SERVER_URL` | Tầng GitHub read-only vẫn chạy; agent chạy code báo "chưa cấu hình" |
| Memory | `lib/adapters/memory/mem0.ts` (`mem0ai` 3.3.1) | 2 chế độ: Platform (`MEM0_API_KEY`) hoặc OSS tự host (`MEM0_OSS_ENABLED=true`); chat chạy bình thường không có memory; mục Memory hiện "chưa bật" |
| Documents hỏi đáp / RAG | `lib/rag/embed.ts` + `lib/rag/cosine.ts` + `lib/rag/index.ts` (Gemini `text-embedding-004`) | Chưa có key embedding thì chunk lưu không có vector, hỏi đáp fallback sang tìm theo từ khóa và ghi rõ; chưa có key AI thì hỏi đáp/tóm tắt không chạy được (báo rõ lý do, không bịa câu trả lời) |

### 3.5. Module Education — placeholder tạm, đa năng

**Quyết định đã đổi so với kiểm toán:** kiểm toán mô tả Education theo hướng giáo dục (soạn giáo án, sinh câu hỏi ABCD/Đúng-Sai, ma trận đề, phạm vi KHTN 6–9 hay + Tin học). Quyết định cuối cùng: **bỏ cách nhìn giáo dục** — module Education chỉ là **placeholder tạm, đa năng**, dùng được cho **nghiên cứu khoa học AI bất kỳ**, không gắn chương trình GDPT 2018, không gắn KHTN hay Tin học.

Ở Giai đoạn 1, Education chỉ có: route `/education`, khung giao diện soạn tài liệu nghiên cứu + sinh câu hỏi bằng LLM, lưu nháp lên Drive. Mọi nội dung do LLM sinh ra đều ghi rõ "bản nháp, cần người dùng duyệt" — tuyệt đối không để LLM "bịa" nội dung chuyên môn rồi trình bày như nguồn chính xác. Code tách riêng (`lib/education/`) để thay phạm vi sau này không ảnh hưởng module khác.

### 3.6. Cấu hình khi triển khai — repo chỉ chứa mẫu + hướng dẫn

Vì SuperRepo là **khung mẫu (template)**, không phải ứng dụng đã cấu hình sẵn cho một deployment cụ thể, nên:

- **Repo chỉ chứa cấu hình mẫu:** file `.env.example` liệt kê tên biến và ghi chú, không chứa giá trị thật nào; các hướng dẫn setup nằm trong `docs/setup/`.
- **Không key thật, không secret thật trong repo:** không có file `.env.local`, không có key JSON Service Account, không có token hay credential nào được commit.
- **Không gắn cứng deployment nào:** repo không trỏ sẵn tới một domain, một Vercel Project hay một Google Cloud project cụ thể nào — domain, project và credential đều do người triển khai tạo và điền lúc triển khai (xem checklist trong [README.md](README.md#checklist-cấu-hình-lúc-triển-khai)).
- **App build được khi chưa cấu hình:** `npm run build` phải pass khi chưa có bất kỳ key thật nào (nguyên tắc ở mục 1, điểm 4); mọi tích hợp chưa cấu hình đều ở trạng thái `not-configured` và giao diện hiện "chưa cấu hình" thay vì lỗi (xem mục 3.4).

### 3.7. Giới hạn đã biết của Giai đoạn 2–6 (ghi rõ để không hiểu sai code)

- **(a) Scope Drive đã xin trong `lib/auth.ts`:** GoogleProvider xin scope `openid email profile https://www.googleapis.com/auth/drive.file` (xem `lib/auth.ts`, đã sửa ở Giai đoạn 2) nên access token trong JWT có quyền Drive. Lưu ý: comment đầu file `lib/drive/client.ts` vẫn ghi "`lib/auth.ts` hiện chưa xin scope này" — đó là comment cũ chưa cập nhật theo code (cần sửa comment khi chạm code, không sửa trong đợt chỉ sửa tài liệu này).
- **(b) Route Documents lưu trực tiếp qua `SheetsDbAdapter`:** `POST /api/documents` (`app/api/documents/route.ts`) dùng `db.appendTabRows("documents", [documentToRow(document)])` với `id: generateId()` trực tiếp, vì `DbAdapter` chưa có phương thức `createDocument` — chỉ đọc `lib/db`, không sửa `lib/db`. Khi nào `DbAdapter` có `createDocument` thì route nên chuyển sang dùng nó.
- **(c) `getDriveClient` nhận `NextRequest`:** `getDriveClient(req: NextRequest)` trong `lib/drive/client.ts` — lấy access token từ JWT qua `getToken({ req })`, **không phải** hàm no-arg. Mọi route Drive (`app/api/drive/*`) đều truyền `req` vào.
- **(d) `lib/documents/mammoth.d.ts` là khai báo kiểu thủ công:** gói `mammoth` không kèm file `.d.ts` và `@types/mammoth` chưa được cài (quy tắc: không chạy `npm install`, không sửa `package.json`) nên file này khai báo tối thiểu API đang dùng (`extractRawText`, `convertToHtml`). Khi nào cài `@types/mammoth` thì **xóa file này** để dùng type chính thức của gói.
- **(e) Hàm tải chunk tài liệu bị trùng lặp có chủ ý:** `app/api/documents/ask/route.ts` và `app/api/documents/summarize/route.ts` mỗi route tự viết lại hàm tải chunk từ tab `embeddings` (không tách helper dùng chung) vì Giai đoạn 3 chỉ được chạm các file trong danh sách cho phép — khi nào được phép thêm file mới thì gom lại một helper chung.

```
SuperRepo/
├── app/
│   ├── (auth)/login/                 # Trang đăng nhập Google (Auth.js v4)
│   ├── (workspace)/
│   │   ├── page.tsx                  # Dashboard
│   │   ├── chat/                     # AI Chat (assistant-ui + AI SDK)
│   │   ├── documents/                # AI Documents (bản nhẹ client-side + adapter MarkItDown)
│   │   ├── research/                 # AI Research (UI + adapter GPT Researcher)
│   │   ├── coding/                   # AI Coding (GitHub read-only + adapter OpenCode)
│   │   ├── memory/                   # AI Memory (UI + adapter mem0)
│   │   ├── education/                # Placeholder đa năng (nghiên cứu khoa học AI)
│   │   ├── drive/                    # Google Drive (Picker + quản lý file)
│   │   ├── projects/                 # Quản lý dự án (chat thread + tài liệu + task)
│   │   └── settings/                 # Cài đặt (key BYOK, provider, giao diện)
│   └── api/
│       ├── auth/[...nextauth]/       # Auth.js v4 route
│       ├── chat/                     # Streaming chat (AI SDK v7)
│       ├── documents/                # Upload + trích xuất (bản nhẹ) + gọi adapter
│       ├── research/                 # Tác vụ nghiên cứu → GPT Researcher worker (khi có)
│       ├── coding/github/            # GitHub API read-only (repo, cây, xem file, tìm code)
│       ├── coding/analyze/           # Phân tích code bằng LLM tiếng Việt
│       ├── coding/opencode/          # Proxy tới OpenCode server (khi có)
│       ├── documents/                # Lưu/liệt kê tài liệu + hỏi đáp (ask/) + tóm tắt (summarize/)
│       ├── memory/                   # Proxy tới mem0 (khi có)
│       └── drive/                    # Google Drive API (OAuth2, scope drive.file; [id]/, token/, upload/, disconnect/)
├── components/
│   ├── ui/                           # shadcn/ui (vendored qua CLI)
│   ├── chat/                         # Thread, Message, Composer (assistant-ui)
│   ├── coding/                       # RepoPicker, FileTree, FileViewer, DiffView, OpencodePanel, VibeProjects
│   ├── documents/                    # DocumentUploader, DocumentList, AskPanel
│   ├── drive/                        # FileList, PickerButton, UploadForm
│   ├── research/                     # TaskList, ReportView
│   ├── memory/                       # MemorySearch
│   ├── education/                    # ItemList, ItemEditor, ItemTypeBadge
│   └── adapter-status.tsx            # Huy hiệu "chưa cấu hình" dùng chung
├── lib/
│   ├── ai/
│   │   ├── providers.ts              # Registry provider: gemini / openrouter / ollama / byok
│   │   └── models.ts                 # Danh sách model free (cấu hình, không hard-code)
│   ├── auth.ts                       # Auth.js v4, JWT session, Google provider, role ADMIN/USER
│   ├── db/
│   │   ├── sheets.ts                 # Client Google Sheets (lazy, chạy được khi chưa có DB)
│   │   └── schema.ts                 # Định nghĩa 7 tab + kiểu dữ liệu từng tab
│   ├── drive/
│   │   ├── client.ts                 # googleapis Drive v3 (scope drive.file); getDriveClient(req: NextRequest)
│   │   └── picker.ts                 # Google Picker (GIS + access token)
│   ├── documents/
│   │   ├── extract.client.ts         # PDF (pdfjs-dist) / DOCX (mammoth) / XLSX (xlsx) phía trình duyệt
│   │   ├── chunk.ts                  # Chia text thành chunk ≤ 4.000 ký tự cho RAG
│   │   └── mammoth.d.ts              # Khai báo kiểu thủ công cho mammoth (xem mục 3.7)
│   ├── github/
│   │   └── client.ts                 # GitHub API read-only (repo, cây, file, tìm code; GITHUB_TOKEN)
│   ├── coding/
│   │   └── diff.ts                   # Diff đơn giản (same/add/del) cho bản sửa đề xuất
│   ├── adapters/
│   │   ├── types.ts                  # AdapterStatus, AdapterConfig (interface chung)
│   │   ├── documents/markitdown.ts   # Gọi worker MarkItDown ngoài
│   │   ├── research/gpt-researcher.ts# Gọi GPT Researcher API ngoài
│   │   ├── coding/opencode.ts        # @opencode-ai/sdk → OPENCODE_SERVER_URL
│   │   └── memory/mem0.ts            # mem0ai SDK: Platform API hoặc OSS
│   ├── education/                    # Workspace đa năng: types.ts + store.ts (localStorage, xuất Markdown)
│   ├── rag/                          # RAG nhẹ trên Sheets: embed.ts (Gemini text-embedding-004), cosine.ts, index.ts
│   └── i18n/                         # Chuỗi tiếng Việt (vi) + khung đa ngôn ngữ
├── public/
├── .env.example                      # Mẫu biến môi trường (không secret thật)
├── .github/workflows/ci.yml          # lint + typecheck + test + build
├── ARCHITECTURE.md
├── LICENSE_AUDIT.md
├── README.md
├── next.config.ts
├── package.json                      # engines: node >= 22
└── tailwind.config / globals.css     # Tailwind v4 + next-themes (Dark/Light)
```

## 5. Luồng đăng nhập (Google OAuth + JWT + role)

1. Người dùng bấm "Đăng nhập bằng Google" tại `/(auth)/login`.
2. Auth.js v4 chuyển hướng tới Google OAuth (Client ID lấy từ `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` — xem [docs/setup/google-oauth.md](docs/setup/google-oauth.md)).
3. Google trả về profile (email, tên, ảnh). Auth.js tạo **phiên JWT** (không lưu session trong DB — đúng với việc DB là Sheets và có thể chưa có).
4. **Role:** email nằm trong `ADMIN_EMAILS` → `ADMIN`; còn lại → `USER`. Role được ghi vào JWT claim và kiểm tra ở cả client (ẩn/hiện menu quản trị) lẫn server (Route Handler chặn API quản trị).
5. Khi chưa cấu hình OAuth (không có Client ID/Secret), trang login hiện rõ "chưa cấu hình đăng nhập" thay vì lỗi khó hiểu; các trang workspace yêu cầu đăng nhập sẽ chuyển về `/login`.
6. Đăng xuất: xóa JWT cookie; key BYOK trong sessionStorage cũng bị xóa theo phiên trình duyệt.

## 6. Luồng chat

```
Người dùng chọn model (từ lib/ai/models.ts)
  → Nhập prompt (kèm key BYOK nếu có — chỉ lưu trong sessionStorage)
  → POST /api/chat
  → Server chọn provider theo thứ tự: key BYOK (nếu có) → key trong biến môi trường
  → AI SDK streamText → streaming về client (assistant-ui Thread)
  → Lỗi 429 (hết quota free): trả thông báo rõ ràng, KHÔNG tự fallback sang model trả phí
  → Khi có DB (Sheets): lưu chat + message vào tab chats/messages (bất đồng bộ, không chặn stream)
  → Khi chưa có DB: chat chỉ tồn tại trong phiên trình duyệt
```

- **Tool calling:** AI SDK `ToolLoopAgent` cho phép model gọi tool (đọc file Drive, tìm trong tài liệu đã upload). Tool chỉ chạy khi adapter tương ứng đã `configured`.
- **Lịch sử:** thread list đọc từ tab `chats`/`messages` trong Sheets; chưa có DB thì dùng localStorage của trình duyệt.

## 7. Schema Sheets (tóm tắt — 7 tab)

Một spreadsheet duy nhất (`GOOGLE_SHEETS_SPREADSHEET_ID`), Service Account được share quyền Editor. Mỗi tab có hàng đầu là header.

| Tab | Cột chính | Ghi chú |
|---|---|---|
| `users` | id, email, name, role, createdAt | Đồng bộ từ profile Google lúc đăng nhập; role từ `ADMIN_EMAILS`; email là định danh chính |
| `projects` | id, userId, name, description, createdAt, updatedAt | Quản lý dự án |
| `chats` | id, userId, title, model, createdAt, updatedAt | Một dòng = một cuộc trò chuyện |
| `messages` | id, chatId, role (user/assistant/system/tool), content, createdAt | Nội dung dài lưu dạng text; file đính kèm lưu link Drive |
| `documents` | id, userId, title, source, createdAt | Chỉ metadata; nội dung file thật ở Drive / phía client, không lưu vào Sheet |
| `embeddings` | id, documentId, chunkText, embeddingJson, createdAt | Một dòng = một chunk đã nhúng vector; `embeddingJson` là chuỗi JSON của mảng số (768 chiều, `text-embedding-004`) |
| `settings` | userId, key, value, updatedAt | Cài đặt theo user, khóa chính là cặp (`userId`, `key`); tác vụ Research lưu ở đây (key `research-tasks`) |

Bảng này khớp `SHEET_TABS` / `SHEET_TAB_ORDER` trong `lib/db/schema.ts` (nguồn đúng duy nhất của schema).

**Quy ước:** `id` là chuỗi duy nhất (dùng `crypto.randomUUID()`); thời gian lưu dạng ISO 8601 (UTC); không dùng công thức trong các tab dữ liệu; `lib/db/sheets.ts` khởi tạo lazy — khi chưa có `GOOGLE_SHEETS_SPREADSHEET_ID` thì mọi hàm DB trả về "chưa cấu hình" thay vì throw lỗi làm sập app.

## 8. Thiết kế RAG nhẹ + giới hạn

Vì DB là Google Sheets (không có pgvector), RAG nhẹ (Giai đoạn 2–6) hoạt động như sau:

1. **Trích xuất:** tài liệu upload (PDF/DOCX/XLSX) được trích xuất thành text phía trình duyệt (`lib/documents/extract.client.ts`), gửi lên server qua `POST /api/documents`.
2. **Chia đoạn (chunking):** text được cắt thành các chunk tối đa 4.000 ký tự (`lib/documents/chunk.ts` — cắt theo đoạn văn → câu → từ, không cắt giữa từ), lưu kèm `documentId` trong tab `embeddings`.
3. **Nhúng embedding:** mỗi chunk (tối đa 100 chunk/lần lưu) được nhúng bằng Gemini `text-embedding-004` free tier (`lib/rag/embed.ts`, vector 768 chiều) và lưu dạng chuỗi JSON vào cột `embeddingJson` của tab `embeddings` (`lib/rag/index.ts` → `indexDocument`). Chưa có `GOOGLE_GENERATIVE_AI_API_KEY` thì `embedText()` trả `null`: tài liệu vẫn lưu nhưng chunk không có embedding — **không giả embedding**.
4. **Tìm kiếm:** khi hỏi đáp (`POST /api/documents/ask`), câu hỏi được nhúng rồi so với vector từng chunk bằng **cosine similarity phía server** (`lib/rag/cosine.ts`, `topKBySimilarity`), chỉ giữ chunk của đúng tài liệu đó và điểm cosine ≥ 0,3, lấy top-5 đưa vào context của model, kèm trích dẫn nguồn. **Chưa có embedding thì fallback sang tìm theo từ khóa** (đếm từ khóa của câu hỏi xuất hiện trong chunk) và response ghi rõ `retrieval: "keyword"` — cách này kém chính xác hơn tìm theo ngữ nghĩa.

**Giới hạn ghi rõ:**
- Có tìm kiếm ngữ nghĩa qua cosine trên embedding (khi đã cấu hình key Gemini); chưa có embedding thì hỏi đáp chỉ còn tìm theo từ khóa.
- Không có index vector (không pgvector): mỗi lần tìm đều đọc toàn bộ tab `embeddings` rồi tính cosine phía server — vài nghìn chunk vẫn chạy được, vượt ~10.000 dòng thì chậm rõ và nên chuyển sang vector DB (Giai đoạn 5+).
- `search` không lọc theo document trước khi tính điểm (tìm trên mọi document) — phía gọi phải tự kiểm tra quyền xem document và lọc đúng tài liệu trước khi đưa chunk vào prompt.
- Index lại cùng một document sẽ thay thế toàn bộ embedding cũ của nó.
- Không index toàn bộ Drive — chỉ tài liệu người dùng chủ động đưa vào workspace.
- Context của model có giới hạn token — chỉ đưa top-k đoạn, không đưa cả tài liệu dài.
- Dữ liệu nhạy cảm không đưa qua model free (xem README).

## 9. Kiểm thử

| Loại | Công cụ | Phạm vi Giai đoạn 1 |
|---|---|---|
| Unit | Vitest | `lib/ai/models.ts` (danh sách model hợp lệ), `lib/db/sheets.ts` (parse/serialize hàng), `lib/adapters/*` (trạng thái adapter theo biến môi trường), `lib/rag/` (chunking, cosine similarity, tìm tương tự), `lib/coding/diff.ts` (diff), `lib/education/store.ts` (lưu/tải localStorage), `lib/adapters/research/` + `lib/adapters/memory/` (trạng thái adapter) |
| Kiểu | `tsc --noEmit` | Toàn bộ codebase (chạy trong CI) |
| Lint | ESLint | `npm run lint` (chạy trong CI) |
| Build | `next build` | Phải pass khi chưa có key thật (chạy trong CI) |
| E2E | Playwright | Giai đoạn sau (cần OAuth + key thật để chạy live) |
| Kiểm thử live (mức 2) | Thủ công | Auth Google, chat với key free, Drive Picker, đọc/ghi Sheets, Research/Coding agent/Memory với hạ tầng thật — cần credential thật, chưa thực hiện |

CI chạy trên Node 22: checkout → `npm ci` → lint → typecheck → `vitest run` → build (xem [.github/workflows/ci.yml](.github/workflows/ci.yml)).

## 10. Lộ trình các giai đoạn sau

| Giai đoạn | Nội dung |
|---|---|
| **1 (đã xong)** | Nền tảng + dashboard, Auth v4, Chat, Drive/Sheets, Documents bản nhẹ |
| **2–6 (đã xây mã nguồn, chưa kiểm thử live)** | Drive (Picker, đọc/ghi/upload, scope `drive.file`); Documents (hỏi đáp + tóm tắt LLM tiếng Việt + trích dẫn, RAG nhẹ cosine trên embedding JSON trong tab `embeddings`); Research (adapter GPT Researcher, tác vụ lưu Sheets/localStorage); Memory (adapter mem0 Platform + OSS, tắt mặc định); Coding (GitHub read-only, phân tích LLM tiếng Việt + diff, adapter OpenCode); Module đa năng (workspace nghiên cứu chung, localStorage, xuất Markdown) |
| **2–6 (còn lại)** | Kiểm thử live mức 2 với credential/hạ tầng thật: OAuth thật, key free thật, Sheets thật, worker MarkItDown, GPT Researcher worker, OpenCode server, mem0 (Platform hoặc tự host) |
| 4 | Deploy Vercel (xem [docs/setup/vercel-deploy.md](docs/setup/vercel-deploy.md)): tạo Vercel Project, Node 22, biến môi trường, redirect URI OAuth cho domain Vercel — **chưa thực hiện** |
| 5+ | Đánh giá lại DB nếu dữ liệu lớn: chuyển sang Postgres/Neon + pgvector là một giai đoạn riêng; mở rộng Education theo phạm vi đã chốt |
