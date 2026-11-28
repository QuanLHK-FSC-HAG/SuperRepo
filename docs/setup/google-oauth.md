# Setup: Google OAuth (đăng nhập bằng Google)

> **Thực hiện lúc triển khai, không phải trong repo.** SuperRepo là khung mẫu: repo chưa cấu hình sẵn Google OAuth — không có Client ID/Secret thật nào trong repo. Các bước dưới đây chỉ làm **khi triển khai** (tạo Client trên Google Cloud Console của bạn rồi điền vào `.env.local` local hoặc biến môi trường trên nền tảng deploy). Chưa làm các bước này thì trang đăng nhập chỉ hiện "chưa cấu hình đăng nhập".
>
> Tài liệu này hướng dẫn tạo Google OAuth Client để đăng nhập SuperRepo bằng tài khoản Google, qua **Auth.js v4 stable (next-auth 4.24.15)**.
>
> ⚠️ **Không commit secret thật** vào repo. Mọi giá trị dưới đây chỉ nằm trong file `.env.local` (local) hoặc biến môi trường trên Vercel (sau này).

## 1. Tạo Google Cloud project

1. Mở [Google Cloud Console](https://console.cloud.google.com/) và đăng nhập bằng tài khoản Google của bạn.
2. Bấm **Select a project** (góc trên bên trái) → **New Project**.
3. Đặt tên project, ví dụ `SuperRepo` → **Create**.
4. Chọn đúng project vừa tạo ở thanh chọn project trước khi làm các bước sau.

## 2. Màn hình OAuth consent (OAuth consent screen)

Google bắt buộc cấu hình màn hình consent trước khi tạo OAuth Client ID.

1. Vào **APIs & Services → OAuth consent screen**.
2. Chọn **User Type**:
   - **External** — cho phép bất kỳ tài khoản Google nào đăng nhập (mặc định; phù hợp vì SuperRepo phân quyền bằng `ADMIN_EMAILS`).
   - **Internal** — chỉ tài khoản trong cùng tổ chức Google Workspace (chỉ chọn nếu bạn dùng Workspace và muốn giới hạn).
3. Điền thông tin app:
   - **App name:** `SuperRepo`
   - **User support email:** email của bạn
   - **Developer contact information:** email của bạn
4. **Scopes:** ở bước này chưa cần thêm scope nào — Auth.js v4 mặc định xin `openid`, `email`, `profile`. (Scope Drive sẽ xin riêng khi người dùng kết nối Drive — xem [google-drive-sheets.md](google-drive-sheets.md).)
5. **Test users (nếu app ở chế độ Testing):** khi app chưa được Google xác minh (unverified), chỉ các email trong danh sách Test users mới đăng nhập được. Thêm email của bạn (và của người kiểm thử) vào đây.
6. Bấm **Save and Continue** qua các bước, rồi **Back to Dashboard**.
7. Lưu ý: app ở chế độ **Testing** thì token hết hạn sau 7 ngày và chỉ test users đăng nhập được. Khi đưa vào sử dụng thật, cần bấm **Publish App** (và có thể cần Google xác minh nếu xin scope nhạy cảm — với scope cơ bản `openid/email/profile` thì thường không cần).

## 3. Tạo OAuth Client ID (Web application)

1. Vào **APIs & Services → Credentials** → **+ Create Credentials** → **OAuth client ID**.
2. **Application type:** chọn **Web application**.
3. **Name:** ví dụ `SuperRepo Web`.
4. **Authorized JavaScript origins** — thêm:
   - `http://localhost:3000` (chạy local)
5. **Authorized redirect URIs** — thêm:
   - `http://localhost:3000/api/auth/callback/google` (chạy local, Auth.js v4)
   - Sau này khi deploy Vercel, thêm redirect URI cho domain Vercel, ví dụ `https://<ten-project>.vercel.app/api/auth/callback/google` — xem [vercel-deploy.md](vercel-deploy.md).
6. Bấm **Create**. Google hiện **Client ID** và **Client Secret** — copy ngay, vì Client Secret chỉ hiện một lần (mất thì phải tạo lại).

## 4. Khai báo biến môi trường

Thêm vào file `.env.local` ở thư mục gốc của repo (không commit file này):

```bash
# Khóa ký phiên JWT — sinh bằng: openssl rand -base64 32
NEXTAUTH_SECRET=<chuoi-ngau-nhien-32-byte-base64>

# URL gốc của app (local)
NEXTAUTH_URL=http://localhost:3000

# OAuth Client ID/Secret vừa tạo ở bước 3
GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=<client-secret>

# Email được quyền ADMIN, phân tách bằng dấu phẩy (không bắt buộc)
ADMIN_EMAILS=admin@example.com
```

> Lưu ý tên biến: Auth.js **v4** dùng `NEXTAUTH_SECRET` / `NEXTAUTH_URL` (khác với `AUTH_SECRET` / `AUTH_URL` của Auth.js v5 trong tài liệu kiểm toán — SuperRepo dùng v4 nên dùng đúng tên biến v4).

## 5. Kiểm tra

1. Chạy `npm run dev`, mở `http://localhost:3000/login`.
2. Bấm "Đăng nhập bằng Google" → chọn tài khoản Google → cho phép.
3. Nếu thành công, bạn được chuyển về dashboard và thấy tên/email của mình.
4. Lỗi thường gặp:
   - `redirect_uri_mismatch` — redirect URI trong code không khớp với URI đã khai báo ở bước 3 (kiểm tra kỹ `http://localhost:3000/api/auth/callback/google`, đúng scheme `http`, đúng cổng `3000`, không thừa dấu `/` cuối).
   - `access_blocked` / "This app isn't verified" — tài khoản chưa nằm trong Test users (thêm vào ở bước 2) hoặc app chưa Publish.
   - Lỗi `NEXTAUTH_SECRET` — chưa khai báo hoặc để trống trong `.env.local`; khởi động lại dev server sau khi sửa `.env.local`.

## 6. Checklist

- [ ] Đã tạo Google Cloud project
- [ ] Đã cấu hình OAuth consent screen (External) + thêm test users
- [ ] Đã tạo OAuth Client ID loại Web application
- [ ] Đã thêm redirect URI `http://localhost:3000/api/auth/callback/google`
- [ ] Đã điền đủ `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` vào `.env.local`
- [ ] Đăng nhập local thành công
