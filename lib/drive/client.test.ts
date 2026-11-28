/**
 * Test lib/drive/client.ts — map dữ liệu Drive API → DriveFile và xử lý
 * lỗi 401/403/404 (không cần gọi Google API thật).
 *
 * Chạy: `npx vitest run lib/drive/client.test.ts`
 */
import { describe, expect, test } from "vitest";
import type { drive_v3 } from "googleapis";
import {
  buildListQuery,
  DRIVE_SCOPE_MESSAGE,
  EXPIRED_SESSION_MESSAGE,
  getDriveErrorStatus,
  isExpiredTokenError,
  isExportableGoogleFile,
  mapDriveFile,
  toDriveError,
} from "./client";

describe("mapDriveFile", () => {
  test("file đầy đủ trường được map giữ nguyên", () => {
    const raw: drive_v3.Schema$File = {
      id: "abc123",
      name: "Ghi chú.txt",
      mimeType: "text/plain",
      modifiedTime: "2026-11-27T09:00:00.000Z",
      size: "1234",
    };
    expect(mapDriveFile(raw)).toEqual({
      id: "abc123",
      name: "Ghi chú.txt",
      mimeType: "text/plain",
      modifiedTime: "2026-11-27T09:00:00.000Z",
      size: "1234",
    });
  });

  test("file thiếu trường tùy chọn vẫn map được, không có modifiedTime/size", () => {
    const raw: drive_v3.Schema$File = {
      id: "doc1",
      name: "Tài liệu",
      mimeType: "application/vnd.google-apps.document",
    };
    expect(mapDriveFile(raw)).toEqual({
      id: "doc1",
      name: "Tài liệu",
      mimeType: "application/vnd.google-apps.document",
    });
  });

  test("thiếu id thì trả null để caller loại khỏi danh sách", () => {
    expect(
      mapDriveFile({ name: "Không có id", mimeType: "text/plain" }),
    ).toBeNull();
  });

  test("thiếu name thì trả null", () => {
    expect(mapDriveFile({ id: "x", mimeType: "text/plain" })).toBeNull();
  });

  test("thiếu mimeType thì trả null", () => {
    expect(mapDriveFile({ id: "x", name: "Không có loại" })).toBeNull();
  });

  test("file trống hoàn toàn thì trả null", () => {
    expect(mapDriveFile({})).toBeNull();
  });
});

describe("buildListQuery", () => {
  test("không có từ khoá thì chỉ loại file trong thùng rác", () => {
    expect(buildListQuery()).toBe("trashed = false");
    expect(buildListQuery("   ")).toBe("trashed = false");
  });

  test("có từ khoá thì tìm theo tên file", () => {
    expect(buildListQuery("báo cáo")).toBe(
      "trashed = false and name contains 'báo cáo'",
    );
  });

  test("dấu nháy đơn trong từ khoá được escape", () => {
    expect(buildListQuery("lớp 10's")).toBe(
      "trashed = false and name contains 'lớp 10\\'s'",
    );
  });
});

describe("isExportableGoogleFile", () => {
  test("Docs/Sheets/Slides cần export", () => {
    expect(isExportableGoogleFile("application/vnd.google-apps.document")).toBe(true);
    expect(isExportableGoogleFile("application/vnd.google-apps.spreadsheet")).toBe(true);
    expect(isExportableGoogleFile("application/vnd.google-apps.presentation")).toBe(true);
  });

  test("file text thường đọc trực tiếp, không export", () => {
    expect(isExportableGoogleFile("text/plain")).toBe(false);
    expect(isExportableGoogleFile("text/markdown")).toBe(false);
    expect(isExportableGoogleFile("application/pdf")).toBe(false);
  });
});

describe("isExpiredTokenError", () => {
  test("GaxiosError dạng { code: 401 } là token hết hạn", () => {
    expect(isExpiredTokenError({ code: 401 })).toBe(true);
  });

  test("GaxiosError dạng { response: { status: 401 } } là token hết hạn", () => {
    expect(isExpiredTokenError({ response: { status: 401 } })).toBe(true);
  });

  test("401 dạng chuỗi không tính là hết hạn (googleapis trả số)", () => {
    expect(isExpiredTokenError({ code: "401" })).toBe(false);
  });

  test("403 không phải token hết hạn", () => {
    expect(isExpiredTokenError({ code: 403 })).toBe(false);
  });

  test("Error thường / null / undefined không phải token hết hạn", () => {
    expect(isExpiredTokenError(new Error("boom"))).toBe(false);
    expect(isExpiredTokenError(null)).toBe(false);
    expect(isExpiredTokenError(undefined)).toBe(false);
  });
});

describe("toDriveError + getDriveErrorStatus", () => {
  test("401 → lỗi tiếng Việt 'Phiên Google đã hết hạn, hãy đăng nhập lại', status 401", () => {
    const error = toDriveError({ code: 401, message: "Unauthorized" });
    expect(error.message).toBe(EXPIRED_SESSION_MESSAGE);
    expect(getDriveErrorStatus({ code: 401 })).toBe(401);
  });

  test("401 dạng response.status cũng map đúng", () => {
    expect(toDriveError({ response: { status: 401 } }).message).toBe(
      EXPIRED_SESSION_MESSAGE,
    );
    expect(getDriveErrorStatus({ response: { status: 401 } })).toBe(401);
  });

  test("403 → lỗi tiếng Việt về quyền Drive, status 403", () => {
    const error = toDriveError({ code: 403, message: "Forbidden" });
    expect(error.message).toBe(DRIVE_SCOPE_MESSAGE);
    expect(getDriveErrorStatus({ code: 403 })).toBe(403);
  });

  test("404 → lỗi 'Không tìm thấy file', status 404", () => {
    const error = toDriveError({ code: 404 });
    expect(error.message).toBe("Không tìm thấy file này trên Google Drive.");
    expect(getDriveErrorStatus({ code: 404 })).toBe(404);
  });

  test("lỗi khác → lỗi chung có kèm chi tiết gốc, status 500", () => {
    const error = toDriveError(new Error("socket hang up"));
    expect(error.message).toContain("Không kết nối được Google Drive");
    expect(error.message).toContain("socket hang up");
    expect(getDriveErrorStatus(new Error("socket hang up"))).toBe(500);
  });

  test("lỗi 401 đã map rồi thì giữ nguyên message", () => {
    const already = new Error(EXPIRED_SESSION_MESSAGE);
    expect(toDriveError(already).message).toBe(EXPIRED_SESSION_MESSAGE);
  });
});
