/**
 * app/api/coding/github/route.ts — Proxy an toàn tới GitHub API (CHỈ ĐỌC).
 *
 * GET /api/coding/github?action=list-repos|tree|file|search
 *   &username=...        (list-repos: repo public của user này)
 *   &owner=...&repo=...  (tree/file/search)
 *   &path=...            (file: đường dẫn file trong repo; search: từ khóa)
 *   &branch=...          (tree/file, tùy chọn — mặc định nhánh chính)
 *
 * - Kiểm tra phiên bằng `getServerSession(authOptions)` trước mọi action.
 * - Token GitHub (nếu có) chỉ dùng phía server trong `lib/github/client.ts`,
 *   không bao giờ trả về client.
 * - Lỗi GitHub (404 repo, 401 token sai, 403 rate limit) được dịch sang
 *   thông báo tiếng Việt rõ ràng (xem `GitHubApiError`).
 */

import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import {
  getFileContent,
  getTree,
  GitHubApiError,
  listRepos,
  searchCode,
} from "@/lib/github/client";

export const maxDuration = 30;

function jsonError(message: string, code: string, status: number): Response {
  return Response.json({ error: message, code }, { status });
}

function mapGitHubError(error: unknown): Response {
  if (error instanceof GitHubApiError) {
    return jsonError(error.message, error.code, error.status);
  }
  console.error("[coding/github] Lỗi không rõ:", error);
  return jsonError(
    "Đã xảy ra lỗi khi gọi GitHub. Thử lại sau ít phút.",
    "GITHUB_ERROR",
    500,
  );
}

export async function GET(req: Request): Promise<Response> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return jsonError(
      "Bạn chưa đăng nhập. Đăng nhập bằng tài khoản Google để dùng module Lập trình.",
      "UNAUTHORIZED",
      401,
    );
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "";
  const owner = url.searchParams.get("owner")?.trim() ?? "";
  const repo = url.searchParams.get("repo")?.trim() ?? "";
  const path = url.searchParams.get("path")?.trim() ?? "";
  const branch = url.searchParams.get("branch")?.trim() || undefined;
  const username = url.searchParams.get("username")?.trim() || undefined;

  try {
    switch (action) {
      case "list-repos": {
        const repos = await listRepos(username);
        return Response.json({ repos });
      }
      case "tree": {
        if (!owner || !repo) {
          return jsonError(
            "Thiếu owner hoặc repo. Nhập đầy đủ owner/repo để xem cây thư mục.",
            "BAD_REQUEST",
            400,
          );
        }
        const tree = await getTree(owner, repo, branch);
        return Response.json({ owner, repo, branch: branch ?? null, tree });
      }
      case "file": {
        if (!owner || !repo || !path) {
          return jsonError(
            "Thiếu owner, repo hoặc đường dẫn file.",
            "BAD_REQUEST",
            400,
          );
        }
        const file = await getFileContent(owner, repo, path, branch);
        return Response.json({ file });
      }
      case "search": {
        if (!path) {
          return jsonError(
            "Nhập từ khóa để tìm trong code.",
            "BAD_REQUEST",
            400,
          );
        }
        const results = await searchCode(path, owner || undefined, repo || undefined);
        return Response.json({ results });
      }
      default:
        return jsonError(
          "Action không hợp lệ. Dùng một trong: list-repos, tree, file, search.",
          "BAD_REQUEST",
          400,
        );
    }
  } catch (error) {
    return mapGitHubError(error);
  }
}
