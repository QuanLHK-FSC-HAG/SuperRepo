# Kiểm toán giấy phép — SuperRepo

> Tài liệu này tổng hợp giấy phép + phiên bản của 8 repo nguồn, lấy từ **kiểm toán Giai đoạn 0** ([audit-2026-11-27.md](audit-2026-11-27.md), ngày 27/11/2026). Mọi phiên bản/giấy phép dưới đây đều đã được đọc trực tiếp từ GitHub/npm/PyPI trong ngày kiểm toán; chỗ nào không xác minh được sẽ ghi rõ.

## 1. Bảng tổng hợp

| # | Repository | Giấy phép (SPDX) | Phiên bản ổn định mới nhất (27/11/2026) | Vai trò trong SuperRepo |
|---|---|---|---|---|
| 1 | [vercel/chatbot](https://github.com/vercel/chatbot) | **Apache-2.0** (đọc từ file `LICENSE`; GitHub API ghi NOASSERTION) | Template, không có phiên bản npm — bản thân template v3.1.0 (`package.json`) | Nền tảng: khung Next.js + AI Chat + Auth + DB để tham chiếu cấu trúc, **không sao chép nguyên** |
| 2 | [assistant-ui/assistant-ui](https://github.com/assistant-ui/assistant-ui) | **MIT** | `@assistant-ui/react` **0.15.38**; `@assistant-ui/ai-sdk` **0.0.20** | Thành phần giao diện AI Chat (Thread, Message, Composer, ThreadList) |
| 3 | [vercel/ai](https://github.com/vercel/ai) | **Apache-2.0** (đọc từ file `LICENSE`; GitHub API ghi NOASSERTION) | `ai` **7.0.183**; `@ai-sdk/google` **4.0.128**; `@ai-sdk/openai-compatible` **3.0.96** | AI SDK: streaming, tool calling, multi-provider, agent (`ToolLoopAgent`) |
| 4 | [microsoft/markitdown](https://github.com/microsoft/markitdown) | **MIT** | PyPI `markitdown` **0.1.9** (Python ≥ 3.10, < 3.15) | Chuyển PDF/DOCX/PPTX/XLSX → Markdown (adapter tùy chọn) |
| 5 | [pgvector/pgvector](https://github.com/pgvector/pgvector) | **PostgreSQL License** (đọc từ file `LICENSE`; GitHub API ghi NOASSERTION) | **v0.8.7** (nhánh cài đặt trong README) | Extension tìm kiếm vector cho PostgreSQL — chỉ tham khảo thiết kế RAG; **không dùng** ở Giai đoạn 1 (DB là Google Sheets) |
| 6 | [mem0ai/mem0](https://github.com/mem0ai/mem0) | **Apache-2.0** | npm `mem0ai` **3.3.1** (TS SDK, Node ≥ 18); PyPI: chưa xác minh (chỉ dùng TS SDK) | AI Memory: lưu/truy vấn ký ức dài hạn (adapter tùy chọn) |
| 7 | [assafelovic/gpt-researcher](https://github.com/assafelovic/gpt-researcher) | **Apache-2.0** (file `LICENSE` trong repo; ⚠️ metadata PyPI ghi MIT — xem mục 2) | PyPI `gpt-researcher` **0.17.0** (Python 3.12–3.15) | AI Research: agent nghiên cứu sâu, báo cáo có trích dẫn (adapter tùy chọn) |
| 8 | [anomalyco/opencode](https://github.com/anomalyco/opencode) | **MIT** | npm `@opencode-ai/sdk` **1.19.6** (SDK TypeScript cho OpenCode server); CLI `@opencode/cli` qua npm | AI Coding: coding agent (adapter tùy chọn qua SDK) |

Giấy phép của chính SuperRepo: **MIT** — xem [LICENSE](LICENSE) (Copyright (c) 2026 QuanLHK-FSC-HAG).

## 2. Lưu ý mâu thuẫn giấy phép: gpt-researcher

- File `LICENSE` trong repo [assafelovic/gpt-researcher](https://github.com/assafelovic/gpt-researcher) và trang GitHub ghi **Apache-2.0**.
- Nhưng **metadata PyPI** (classifiers) của gói `gpt-researcher` lại ghi **MIT License**.
- Đây có thể là lỗi metadata đóng gói. Kết luận kiểm toán: lấy **Apache-2.0 làm chuẩn** (theo file `LICENSE` trong repo).
- **Ảnh hưởng tới SuperRepo: không có.** SuperRepo **chỉ tích hợp gpt-researcher qua API** (gọi worker GPT Researcher ngoài qua `GPT_RESEARCHER_API_URL`), **không sao chép code** của repo này vào codebase. Mâu thuẫn giấy phép vì vậy không ảnh hưởng tới SuperRepo. Nếu sau này có ý định copy code, phải kiểm tra lại giấy phép trước.

## 3. Khẳng định: SuperRepo không sao chép nguyên repo nguồn nào

- SuperRepo **chỉ cài thư viện qua npm** (ví dụ: `ai`, `@assistant-ui/react`, `mem0ai`, `@opencode-ai/sdk`, `googleapis`) và **tham khảo pattern kiến trúc** (cấu trúc thư mục, cách tổ chức Auth/chat route) từ repo `vercel/chatbot`.
- **Không copy nguyên** bất kỳ repo nguồn nào vào codebase SuperRepo.
- Các module Python không chạy được trên Vercel (MarkItDown, GPT Researcher) chỉ được tích hợp **qua adapter gọi API worker ngoài** — không đưa code Python vào repo.
- Nhờ vậy, SuperRepo tuân thủ đầy đủ các giấy phép nguồn (MIT, Apache-2.0, PostgreSQL License, ISC) mà không cần đính kèm thêm điều khoản nào ngoài giấy phép MIT của chính repo.

## 4. Giấy phép drizzle-orm chưa xác minh được

- Trong phiên kiểm toán Giai đoạn 0, giấy phép của gói `drizzle-orm` **chưa xác minh được** (cần kiểm tra lại khi cài).
- **Không ảnh hưởng tới SuperRepo ở Giai đoạn 1:** theo quyết định kiến trúc đã chốt, database là **Google Sheets** (qua `googleapis`), **không dùng Drizzle ORM** và không dùng Postgres/Neon. Vì vậy gói `drizzle-orm` không được cài và giấy phép của nó không liên quan tới Giai đoạn 1.
- Nếu ở giai đoạn sau dự án quyết định chuyển sang Postgres, phải xác minh lại giấy phép của `drizzle-orm` (và của `@neondatabase/serverless`) trước khi cài.

## 5. Ghi chú khác

- `next-auth` 4.24.15 dùng giấy phép **ISC**; Auth.js v5 beta cũng ISC — SuperRepo dùng v4 stable nên dùng đúng giấy phép ISC của v4.
- Gói `googleapis` 190.0.0 dùng giấy phép **Apache-2.0**; gói nặng (~246 MB khi giải nén) vì chứa toàn bộ API Google — nếu build chậm, phương án nhẹ là `google-auth-library` + gọi trực tiếp Drive/Sheets REST API bằng `fetch`.
- Khi cài thêm bất kỳ thư viện nào, cập nhật bảng ở mục 1 và kiểm tra giấy phép của thư viện đó trước khi đưa vào `package.json`.
