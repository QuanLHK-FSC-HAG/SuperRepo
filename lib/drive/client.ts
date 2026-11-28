/**
 * lib/drive/client.ts — Client Google Drive API v3 (server-only).
 *
 * Dùng `googleapis` (Drive v3) với access token OAuth của Google lấy từ JWT
 * của phiên đăng nhập (xem `lib/auth.ts`: callback `jwt` đã gắn
 * `accessToken` / `refreshToken` từ `account` vào token).
 *
 * Quy ước repo khung mẫu: cấu hình thật chỉ điền lúc triển khai. Khi người
 * dùng chưa đăng nhập Google (không có access token trong JWT),
 * `getDriveClient()` trả `null` — route sẽ trả 503 "chưa cấu hình/kết nối"
 * thay vì crash. KHÔNG giả lập dữ liệu, KHÔNG tự tạo token.
 *
 * LƯU Ý VỀ SCOPE (quan trọng khi kiểm thử live): access token trong JWT chỉ
 * có quyền Drive khi OAuth lúc đăng nhập xin scope Drive
 * (`https://www.googleapis.com/auth/drive.file`). `lib/auth.ts` ĐÃ xin
 * scope này trong `GoogleProvider.authorization.params` (sửa ở khâu tích
 * hợp Giai đoạn 1–6) nên token đăng nhập mới có quyền Drive; token của
 * phiên đăng nhập CŨ (trước khi sửa) vẫn thiếu scope và gọi Drive có thể
 * trả 403 — đăng xuất rồi đăng nhập lại để lấy token mới. Xem
 * `DRIVE_SCOPE_MESSAGE` bên dưới.
 */
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { google, type drive_v3 } from "googleapis";

/** File trả về từ Drive API, đã chuẩn hoá cho nhóm Documents dùng. */
export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
}

/** Client Drive tối thiểu mà module Drive + Documents cần. */
export interface DriveClient {
  listFiles(query?: string): Promise<DriveFile[]>;
  getFile(fileId: string): Promise<{ name: string; mimeType: string; content: string }>;
  uploadText(name: string, content: string, mimeType?: string): Promise<DriveFile>;
}

/** Thông báo lỗi khi access token Google đã hết hạn (HTTP 401). */
export const EXPIRED_SESSION_MESSAGE = "Phiên Google đã hết hạn, hãy đăng nhập lại.";

/** Thông báo lỗi khi token không có quyền Drive (HTTP 403). */
export const DRIVE_SCOPE_MESSAGE =
  "Tài khoản Google chưa cấp quyền truy cập Drive cho SuperRepo. Hãy đăng nhập lại và đồng ý quyền truy cập Drive.";

/** Thông báo lỗi chung khi gọi Drive API thất bại. */
export const DRIVE_GENERIC_MESSAGE = "Không kết nối được Google Drive. Thử lại sau ít phút.";

/** MIME type của file Google Workspace (Docs/Sheets/Slides) — phải export mới đọc được nội dung. */
const GOOGLE_WORKSPACE_MIME_TYPES = new Set([
  "application/vnd.google-apps.document",
  "application/vnd.google-apps.spreadsheet",
  "application/vnd.google-apps.presentation",
]);

/**
 * File Google Workspace (Docs/Sheets/Slides) có đọc được nội dung text
 * qua `files.export` không? File thường (txt, md, csv...) thì đọc trực
 * tiếp bằng `files.get` với `alt=media`.
 */
export function isExportableGoogleFile(mimeType: string): boolean {
  return GOOGLE_WORKSPACE_MIME_TYPES.has(mimeType);
}

/**
 * Map một file thô từ Drive API (`Schema$File`) sang `DriveFile`.
 * Trả `null` khi thiếu trường bắt buộc (id / name / mimeType) để caller
 * loại bỏ khỏi danh sách thay vì hiện file lỗi.
 */
export function mapDriveFile(file: drive_v3.Schema$File): DriveFile | null {
  if (!file.id || !file.name || !file.mimeType) return null;
  const mapped: DriveFile = {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
  };
  if (file.modifiedTime) mapped.modifiedTime = file.modifiedTime;
  if (file.size) mapped.size = file.size;
  return mapped;
}

/**
 * Ghép chuỗi truy vấn tìm kiếm cho `files.list` (ngôn ngữ query của Drive).
 * Luôn loại file trong thùng rác; có từ khoá thì tìm theo tên file.
 * Dấu nháy đơn trong từ khoá được escape theo cú pháp Drive (`\'`).
 */
export function buildListQuery(query?: string): string {
  const base = "trashed = false";
  const keyword = query?.trim();
  if (!keyword) return base;
  return `${base} and name contains '${keyword.replace(/'/g, "\\'")}'`;
}

/** Lỗi HTTP 401 từ Google có dạng GaxiosError: `code === 401` hoặc `response.status === 401`. */
export function isExpiredTokenError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; response?: { status?: unknown } };
  return record.code === 401 || record.response?.status === 401;
}

function isForbiddenError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; response?: { status?: unknown } };
  return record.code === 403 || record.response?.status === 403;
}

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; response?: { status?: unknown } };
  return record.code === 404 || record.response?.status === 404;
}

/**
 * Đổi lỗi thô từ googleapis thành Error tiếng Việt thân thiện để route
 * trả về cho client. 401 → phiên hết hạn; 403 → chưa cấp quyền Drive;
 * 404 → không tìm thấy file; còn lại → lỗi chung.
 */
export function toDriveError(error: unknown): Error {
  if (error instanceof Error && error.message === EXPIRED_SESSION_MESSAGE) return error;
  if (isExpiredTokenError(error)) return new Error(EXPIRED_SESSION_MESSAGE);
  if (isForbiddenError(error)) return new Error(DRIVE_SCOPE_MESSAGE);
  if (isNotFoundError(error)) return new Error("Không tìm thấy file này trên Google Drive.");
  if (error instanceof Error) return new Error(`${DRIVE_GENERIC_MESSAGE} (${error.message})`);
  return new Error(DRIVE_GENERIC_MESSAGE);
}

/** HTTP status tương ứng cho lỗi Drive đã map (để route dùng chung). */
export function getDriveErrorStatus(error: unknown): number {
  if (isExpiredTokenError(error)) return 401;
  if (isForbiddenError(error)) return 403;
  if (isNotFoundError(error)) return 404;
  return 500;
}

/** Tạo DriveClient từ một access token Google hợp lệ. */
export function createDriveClient(accessToken: string): DriveClient {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  const drive = google.drive({ version: "v3", auth });

  return {
    async listFiles(query?: string): Promise<DriveFile[]> {
      try {
        const res = await drive.files.list({
          q: buildListQuery(query),
          fields: "files(id,name,mimeType,modifiedTime,size)",
          pageSize: 100,
          orderBy: "modifiedTime desc",
          spaces: "drive",
        });
        const files = res.data.files ?? [];
        const mapped: DriveFile[] = [];
        for (const file of files) {
          const item = mapDriveFile(file);
          if (item) mapped.push(item);
        }
        return mapped;
      } catch (error) {
        throw toDriveError(error);
      }
    },

    async getFile(
      fileId: string,
    ): Promise<{ name: string; mimeType: string; content: string }> {
      try {
        const meta = await drive.files.get({
          fileId,
          fields: "name,mimeType",
        });
        const name = meta.data.name ?? "";
        const mimeType = meta.data.mimeType ?? "";
        if (!name || !mimeType) {
          throw new Error("Không tìm thấy file này trên Google Drive.");
        }

        let content: string;
        if (isExportableGoogleFile(mimeType)) {
          // File Google Docs/Sheets/Slides: export sang text thuần.
          const res = await drive.files.export(
            { fileId, mimeType: "text/plain" },
            { responseType: "text" },
          );
          content = typeof res.data === "string" ? res.data : String(res.data ?? "");
        } else {
          // File text thường: tải nội dung trực tiếp.
          const res = await drive.files.get(
            { fileId, alt: "media" },
            { responseType: "text" },
          );
          content = typeof res.data === "string" ? res.data : String(res.data ?? "");
        }
        return { name, mimeType, content };
      } catch (error) {
        throw toDriveError(error);
      }
    },

    async uploadText(name: string, content: string, mimeType = "text/plain"): Promise<DriveFile> {
      try {
        const res = await drive.files.create({
          requestBody: { name, mimeType },
          media: { mimeType, body: content },
          fields: "id,name,mimeType,modifiedTime,size",
        });
        const mapped = mapDriveFile(res.data);
        if (!mapped) {
          throw new Error("Google Drive trả về file không đầy đủ thông tin.");
        }
        return mapped;
      } catch (error) {
        throw toDriveError(error);
      }
    },
  };
}

/**
 * Lấy DriveClient cho phiên hiện tại.
 *
 * Đọc access token Google từ JWT của phiên (đã gắn trong callback `jwt`
 * của `lib/auth.ts`). Không có token (chưa đăng nhập Google / phiên
 * không chứa token) thì trả `null` — caller tự trả 503 "chưa kết nối".
 */
export async function getDriveClient(req: NextRequest): Promise<DriveClient | null> {
  const token = await getToken({ req });
  const accessToken = token?.accessToken;
  if (typeof accessToken !== "string" || !accessToken) return null;
  return createDriveClient(accessToken);
}
