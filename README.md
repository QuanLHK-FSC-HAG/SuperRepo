# SuperRepo — AI Workspace tổng hợp

> **Bản chất của repo:** SuperRepo là **sự tổng hợp có tổ chức các nền tảng để cung cấp công cụ xây webapp bài bản** — một bộ khung / công cụ tổng hợp (AI Workspace template), **không phải một ứng dụng đã cấu hình sẵn cho một deployment cụ thể**.
>
> Vì là repo khung mẫu nên **cấu hình chi tiết chỉ thực hiện khi load/triển khai**: repo chỉ chứa cấu hình mẫu (`.env.example`) và hướng dẫn trong `docs/setup/`, không chứa key thật, không gắn cứng domain, Vercel Project hay Google Cloud project nào. App build được khi chưa có bất kỳ cấu hình thật nào — mọi tích hợp chưa cấu hình đều hiện "chưa cấu hình" thay vì lỗi.

## SuperRepo là gì

Một web app **Next.js 16 App Router** duy nhất, gom nhiều module AI vào một workspace dùng chung: Chat, Documents, Research, Coding, Memory, module đa năng (placeholder), Drive, Projects, Settings. Giao diện **tiếng Việt**, responsive, Dark/Light.

| Module | Nội dung |
|---|---|
| **Dashboard** | Trang chính workspace, điều hướng các module |
| **AI Chat** | Chat streaming (assistant-ui + Vercel AI SDK), chọn model free trong file cấu hình, lịch sử qua Sheets, đính kèm file, BYOK chỉ lưu trong phiên trình duyệt, giới hạn 30 tin nhắn/giờ |
| **AI Documents** | Đọc PDF/DOCX/XLSX phía trình duyệt (pdfjs/mammoth/xlsx), hỏi đáp + tóm tắt + trích dẫn nguồn, RAG nhẹ trên Sheets, lưu kết quả lên Drive |
| **AI Research** | Giao diện tạo tác vụ nghiên cứu, adapter gọi GPT Researcher (worker ngoài) — chưa cấu hình thì API trả 503, không giả lập báo cáo |
| **AI Coding** | GitHub chỉ đọc (chọn repo, xem cây/file, phân tích bằng LLM tiếng Việt, xem diff), quản lý dự án Vibe Coding, adapter OpenCode trỏ tới server ngoài |
| **AI Memory** | Adapter mem0 (Platform API hoặc OSS tự host), tắt mặc định; LLM/embedding ép sang provider miễn phí |
| **Module đa năng** | Workspace nghiên cứu chung (document/question/matrix/note/task), lưu localStorage, xuất Markdown — cố tình không gắn giáo dục, dùng cho nghiên cứu khoa học AI bất kỳ |
| **Google Drive** | Drive API v3 (scope `drive.file`), Google Picker, đọc/ghi file, lưu kết quả AI, ngắt kết nối |
| **Projects / Settings** | Quản lý dự án; cài đặt provider, key BYOK, giao diện |

## Nguyên tắc thiết kế

1. **Free-first + BYOK** — ưu tiên model miễn phí (Gemini free tier, OpenRouter model `:free`, Ollama local); key người dùng tự mang chỉ lưu trong phiên trình duyệt (sessionStorage), không lưu lên server.
2. **Mọi chức năng nặng = adapter tùy chọn** với 3 trạng thái rõ ràng: `configured` / `not-configured` / `unsupported-on-vercel`. Không trạng thái nào giả lập kết quả — chưa cấu hình thì hiện "chưa cấu hình".
3. **Không có DB vẫn chạy được** — Auth JWT + BYOK + provider free trực tiếp; Google Sheets chỉ cần khi dùng lịch sử chat, RAG, Memory, lưu trữ dự án.
4. **Mặc định không fallback sang model trả phí** — model free hết quota (lỗi 429) thì UI báo rõ, không tự chuyển sang model tính tiền. Chỉ dùng model trả phí khi người dùng tự chọn trong Settings (`ALLOW_PAID_MODEL_FALLBACK=false` mặc định).

## Stack

| Thành phần | Lựa chọn |
|---|---|
| Framework | Next.js 16.4.6 App Router, React 19.3.1, TypeScript 5.9.3 |
| UI | Tailwind CSS 4.3.5, shadcn/ui, next-themes (Dark/Light) |
| AI | Vercel AI SDK 7.0.183 (`ai`, `@ai-sdk/google` 4.0.128, `@ai-sdk/openai-compatible` 3.0.96), @assistant-ui/react 0.15.38 |
| Auth | Auth.js v4 stable (`next-auth` 4.24.15), Google OAuth, phiên JWT, phân quyền ADMIN/USER qua `ADMIN_EMAILS` |
| Database | Google Sheets (`googleapis` 190.0.0) — 7 tab: users, projects, chats, messages, documents, embeddings, settings |
| File | Google Drive API v3, scope `drive.file` (chỉ file do app tạo/mở) |
| RAG nhẹ | Embedding Gemini `text-embedding-004` (768 chiều) lưu dạng JSON trong tab `embeddings`, cosine similarity phía server (ngưỡng 0,3, top-5); chưa có embedding thì fallback tìm theo từ khóa |
| Test / CI | Vitest, ESLint 9, GitHub Actions (lint + typecheck + test + build) |
| Yêu cầu | **Node.js ≥ 22** |

Chi tiết kiến trúc, lý do chọn từng thành phần và các đánh đổi: xem [ARCHITECTURE.md](ARCHITECTURE.md). Giấy phép các repo nguồn đã tham chiếu: xem [LICENSE_AUDIT.md](LICENSE_AUDIT.md) (kiểm toán Giai đoạn 0: [audit-2026-11-27.md](audit-2026-11-27.md)). Giấy phép của chính SuperRepo: **MIT** — xem [LICENSE](LICENSE).

## Chạy local

```bash
npm install
cp .env.example .env.local   # điền giá trị thật vào .env.local (file này đã nằm trong .gitignore)
npm run dev                  # http://localhost:3000
npm run build                # production build — phải pass khi chưa có key thật nào
npm run lint                 # kiểm tra lint
npm run typecheck            # tsc --noEmit
npm test                     # Vitest, 118 test
```

## Checklist cấu hình lúc triển khai

Mọi cấu hình dưới đây chỉ điền **lúc triển khai** (local `.env.local` hoặc biến môi trường trên Vercel). Repo không chứa giá trị thật nào — `.env.example` chỉ liệt kê tên biến và ghi chú.

| Nhóm | Biến | Ghi chú |
|---|---|---|
| Auth | `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `ADMIN_EMAILS` | `NEXTAUTH_SECRET`: sinh bằng `openssl rand -base64 32`; `ADMIN_EMAILS`: email được quyền quản trị, phân cách bằng dấu phẩy |
| Google OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Tạo trong Google Cloud Console; redirect URI theo domain triển khai. Hướng dẫn: [docs/setup/google-oauth.md](docs/setup/google-oauth.md) |
| Google Sheets (DB) | `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Một spreadsheet duy nhất, 7 tab (xem [ARCHITECTURE.md](ARCHITECTURE.md) mục 7); share quyền Editor cho Service Account. Hướng dẫn: [docs/setup/google-drive-sheets.md](docs/setup/google-drive-sheets.md) |
| AI miễn phí | `GOOGLE_GENERATIVE_AI_API_KEY` (Gemini) hoặc `OPENROUTER_API_KEY` (chỉ model free), `OLLAMA_BASE_URL` | BYOK nhập lúc dùng, chỉ lưu trong phiên trình duyệt |
| Google Drive | `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `NEXT_PUBLIC_GOOGLE_API_KEY` | Scope `drive.file` |
| Tùy chọn | `GITHUB_TOKEN` (repo riêng, module Coding), `OPENCODE_SERVER_URL`, `GPT_RESEARCHER_API_URL`, `MEM0_API_KEY` hoặc `MEM0_OSS_ENABLED=true` (+ `MEM0_OSS_LLM_PROVIDER`, `MEM0_OSS_EMBEDDER_PROVIDER`, `MEM0_OSS_OLLAMA_BASE_URL`, `MEM0_OSS_DB_PATH`), `MARKITDOWN_WORKER_URL` | Chưa cấu hình thì các adapter hiện "chưa cấu hình" |
| Chính sách model | `ALLOW_PAID_MODEL_FALLBACK=false` | Mặc định không tự chuyển sang model trả phí |

**Deploy Vercel (trong tương lai, chưa thực hiện):** xem [docs/setup/vercel-deploy.md](docs/setup/vercel-deploy.md) — tạo Vercel Project, Node 22.x, khai báo biến môi trường trên Vercel Dashboard. Chưa tạo Vercel Project, chưa deploy, chưa kết nối domain.

## Mức độ hoàn thiện (Giai đoạn 1–6)

| Mức | Nghĩa | Module |
|---|---|---|
| **1 — Đã triển khai và kiểm thử** | Chạy local, có test/build chứng minh | Scaffold Next.js 16 + React 19 + TS + Tailwind 4 + shadcn/ui + CI; Dashboard tiếng Việt, responsive, Dark/Light; production build 26 routes chạy được khi chưa có `.env`; unit test 118/118 (diff, cosine/RAG, Sheets mapping, mem0 config, AI limits/models, Drive client, chunking tài liệu, store module đa năng…) |
| **2 — Đã viết mã, chưa kiểm thử với dịch vụ thật** | Cần cấu hình thật mới biết chạy live hay không; chưa cấu hình thì trả 503 / hiện "chưa cấu hình", không giả lập kết quả | Đăng nhập Google (Auth.js v4, JWT, ADMIN/USER, bảo vệ route/API, cô lập dữ liệu theo email); AI Chat (streaming, model free trong `lib/ai/models.ts`, lịch sử qua Sheets, BYOK sessionStorage, giới hạn 30 tin/giờ); Sheets adapter (7 tab) + RAG nhẹ; Drive (API v3, scope `drive.file`, Picker, đọc/ghi, ngắt kết nối); Documents (đọc PDF/DOCX/XLSX phía trình duyệt, hỏi đáp + tóm tắt + trích dẫn, lưu lên Drive); Research (adapter GPT Researcher); Memory (adapter mem0 Platform/OSS, tắt mặc định); Coding (GitHub chỉ đọc, phân tích LLM tiếng Việt, diff, adapter OpenCode) |
| **3 — Mới có giao diện hoặc adapter** | Chưa có dịch vụ thật phía sau | Trang Research/Memory (giao diện + adapter); module đa năng (chỉ lưu localStorage, xuất Markdown) |
| **4 — Chưa triển khai** | Ngoài phạm vi | Deploy Vercel (không tạo Vercel Project, không kết nối Vercel — theo giới hạn của dự án) |

## Cấu trúc thư mục

```
SuperRepo/
├── app/
│   ├── (auth)/login/                 # Trang đăng nhập Google (Auth.js v4)
│   ├── (workspace)/
│   │   ├── page.tsx                  # Dashboard
│   │   ├── chat/                     # AI Chat
│   │   ├── documents/                # AI Documents
│   │   ├── research/                 # AI Research
│   │   ├── coding/                   # AI Coding
│   │   ├── memory/                   # AI Memory
│   │   ├── education/                # Module đa năng (placeholder)
│   │   ├── drive/                    # Google Drive
│   │   ├── projects/                 # Quản lý dự án
│   │   └── settings/                 # Cài đặt
│   └── api/                          # Route Handlers: auth, chat, documents, research,
│                                      # coding, memory, drive
├── components/                       # shadcn/ui + chat/coding/documents/drive/research/memory/education
├── lib/
│   ├── ai/                           # providers.ts, models.ts (model free, không hard-code)
│   ├── auth.ts                       # Auth.js v4, JWT, Google provider, role ADMIN/USER
│   ├── db/                           # sheets.ts (Sheets adapter) + schema.ts (7 tab)
│   ├── drive/                        # client.ts (Drive v3) + picker.ts
│   ├── documents/                    # extract.client.ts, chunk.ts
│   ├── adapters/                     # types.ts + markitdown / gpt-researcher / opencode / mem0
│   ├── education/                    # store.ts (localStorage) + types.ts
│   ├── rag/                          # embed.ts, cosine.ts, index.ts (RAG nhẹ trên Sheets)
│   └── i18n/                         # Chuỗi tiếng Việt
├── docs/
│   ├── database-sheets.md
│   └── setup/                        # google-oauth.md, google-drive-sheets.md, vercel-deploy.md
├── .env.example                      # Mẫu biến môi trường (không secret thật)
├── .github/workflows/ci.yml          # lint + typecheck + test + build
├── ARCHITECTURE.md                   # Kiến trúc chi tiết + quyết định + giới hạn đã biết
├── LICENSE_AUDIT.md                  # Giấy phép + phiên bản 8 repo nguồn
├── audit-2026-11-27.md               # Báo cáo kiểm toán Giai đoạn 0
└── README.md
```

## Giới hạn đã biết

- Cảnh báo Next 16 "middleware deprecated" (build vẫn pass; chưa migrate khi chưa kiểm tra tương thích `withAuth` của next-auth v4).
- Route Documents dùng `appendTabRows("documents", …)` trực tiếp vì `DbAdapter` chưa có `createDocument`.
- `getDriveClient` nhận `NextRequest` (không phải no-arg như spec ban đầu).
- `lib/documents/mammoth.d.ts` là khai báo kiểu thủ công — xóa khi cài `@types/mammoth`.
- RAG nhẹ không có index vector: mỗi lần tìm đọc toàn bộ tab `embeddings` rồi tính cosine phía server; vượt ~10.000 dòng thì chậm và nên chuyển sang vector DB (giai đoạn sau).
- Dữ liệu nhạy cảm không đưa qua model free.
