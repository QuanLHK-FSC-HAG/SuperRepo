/**
 * lib/github/client.ts — Client GitHub API (CHỈ ĐỌC) cho module Coding.
 *
 * CHỈ CHẠY PHÍA SERVER (route handler / server action). Token GitHub
 * (`GITHUB_TOKEN`) chỉ đọc từ biến môi trường LÚC REQUEST, không bao giờ
 * đưa ra client, không log, không commit vào repo.
 *
 * - Có token: đọc được cả repo riêng (mà token được cấp quyền) + giới hạn
 *   rate cao hơn (5.000 request/giờ).
 * - Không token: CHỈ xem được repo public, giới hạn rate rất thấp
 *   (60 request/giờ cho mỗi IP) — GitHub có thể trả 403 rate limit bất cứ
 *   lúc nào. Muốn xem repo riêng hoặc dùng ổn định thì cấu hình
 *   `GITHUB_TOKEN` (classic PAT với scope `repo:read`, hoặc fine-grained
 *   token chỉ quyền đọc nội dung repo).
 *
 * KHÔNG có chức năng ghi: không commit, không tạo PR, không sửa file trên
 * GitHub. Mọi đề xuất sửa code chỉ hiển thị dạng diff để người dùng tự
 * áp dụng (xem `lib/coding/diff.ts`).
 */

const GITHUB_API_BASE = "https://api.github.com";

/** Ký tự cho phép trong owner/repo (ngăn injection vào URL/path). */
const NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;

/** Một repo GitHub (tóm tắt, đủ cho RepoPicker). */
export interface GitHubRepo {
  fullName: string;
  owner: string;
  name: string;
  description: string | null;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

/** Một mục trong cây thư mục của repo. */
export interface GitHubTreeItem {
  /** Đường dẫn đầy đủ trong repo, vd: `src/index.ts`. */
  path: string;
  /** Loại: `blob` (file) hoặc `tree` (thư mục). */
  type: "blob" | "tree";
  /** Kích thước file (byte). Thư mục không có trường này. */
  size?: number;
}

/** Nội dung một file trong repo. */
export interface GitHubFile {
  path: string;
  /** Nội dung file đã giải mã UTF-8. */
  content: string;
  /** Kích thước file (byte). */
  size: number;
  /** SHA của blob (để đối chiếu phiên bản file khi cần). */
  sha: string;
}

/**
 * Lỗi gọi GitHub API. `status` là mã HTTP của GitHub (404/401/403/...),
 * `message` đã là tiếng Việt để route trả thẳng cho UI.
 */
export class GitHubApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
    this.code = code;
  }
}

function validateName(value: string, label: string): void {
  if (!NAME_PATTERN.test(value) || value === "." || value === "..") {
    throw new GitHubApiError(
      400,
      "BAD_REQUEST",
      `${label} không hợp lệ: chỉ dùng chữ, số, dấu gạch ngang, gạch dưới và dấu chấm.`,
    );
  }
}

function validatePath(path: string): void {
  if (!path || path.startsWith("/") || path.includes("..")) {
    throw new GitHubApiError(
      400,
      "BAD_REQUEST",
      "Đường dẫn file không hợp lệ.",
    );
  }
}

/** Đọc token lúc request — build không cần token này. */
function getToken(): string | undefined {
  return process.env.GITHUB_TOKEN?.trim() || undefined;
}

/** `true` khi server đã cấu hình GITHUB_TOKEN (đọc được repo riêng). */
export function hasGitHubToken(): boolean {
  return Boolean(getToken());
}

/** Dịch lỗi HTTP của GitHub sang thông báo tiếng Việt rõ ràng. */
function toGitHubError(res: Response, context: string): GitHubApiError {
  const remaining = res.headers.get("x-ratelimit-remaining");
  if (res.status === 404) {
    return new GitHubApiError(
      404,
      "NOT_FOUND",
      `${context} không tìm thấy — kiểm tra lại tên repo/đường dẫn, hoặc repo này là riêng tư và chưa cấu hình GITHUB_TOKEN.`,
    );
  }
  if (res.status === 401) {
    return new GitHubApiError(
      401,
      "BAD_TOKEN",
      "GITHUB_TOKEN không hợp lệ hoặc đã hết hạn. Kiểm tra lại token trên server.",
    );
  }
  if (res.status === 403) {
    if (remaining === "0") {
      const reset = res.headers.get("x-ratelimit-reset");
      const when = reset
        ? ` Giới hạn sẽ mở lại lúc ${new Date(Number(reset) * 1000).toLocaleTimeString("vi-VN")}.`
        : "";
      return new GitHubApiError(
        403,
        "RATE_LIMITED",
        `Đã vượt giới hạn gọi GitHub API (không token chỉ được 60 request/giờ).${when} Cấu hình GITHUB_TOKEN để tăng lên 5.000 request/giờ.`,
      );
    }
    return new GitHubApiError(
      403,
      "FORBIDDEN",
      `${context} bị GitHub từ chối — có thể repo là riêng tư (cần GITHUB_TOKEN có quyền đọc) hoặc token thiếu quyền.`,
    );
  }
  if (res.status === 422) {
    return new GitHubApiError(
      422,
      "UNPROCESSABLE",
      `${context} không hợp lệ theo yêu cầu của GitHub (vd: cây repo quá lớn để lấy một lần).`,
    );
  }
  return new GitHubApiError(
    res.status,
    "GITHUB_ERROR",
    `GitHub trả lỗi ${res.status} khi ${context.toLowerCase()}. Thử lại sau ít phút.`,
  );
}

async function githubFetch(path: string, context: string): Promise<unknown> {
  const token = getToken();
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    // GitHub API không cache phía server Next — luôn lấy mới.
    cache: "no-store",
  });
  if (!res.ok) throw toGitHubError(res, context);
  return res.json() as Promise<unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toRepo(raw: unknown): GitHubRepo {
  if (!isRecord(raw)) throw new Error("Dữ liệu repo từ GitHub sai định dạng.");
  const owner = isRecord(raw.owner) ? String(raw.owner.login ?? "") : "";
  return {
    fullName: String(raw.full_name ?? ""),
    owner,
    name: String(raw.name ?? ""),
    description:
      typeof raw.description === "string" ? raw.description : null,
    isPrivate: raw.private === true,
    defaultBranch: String(raw.default_branch ?? "main"),
    htmlUrl: String(raw.html_url ?? ""),
    updatedAt: String(raw.updated_at ?? ""),
  };
}

/**
 * Liệt kê repo.
 *
 * - Có `username`: liệt kê repo PUBLIC của người đó (không cần token).
 * - Không `username` + có token: liệt kê repo của chính chủ token
 *   (`/user/repos`, gồm cả repo riêng).
 * - Không `username` + không token: không biết lấy repo của ai → ném lỗi
 *   tiếng Việt, hướng dẫn nhập owner/repo thủ công hoặc cấu hình token.
 */
export async function listRepos(username?: string): Promise<GitHubRepo[]> {
  const name = username?.trim();
  if (name) {
    validateName(name, "Tên người dùng GitHub");
    const raw = await githubFetch(
      `/users/${encodeURIComponent(name)}/repos?per_page=100&sort=updated`,
      "Liệt kê repo public",
    );
    if (!Array.isArray(raw)) throw new Error("Dữ liệu repo từ GitHub sai định dạng.");
    return raw.map(toRepo);
  }
  if (!getToken()) {
    throw new GitHubApiError(
      503,
      "NOT_CONFIGURED",
      "Chưa cấu hình GITHUB_TOKEN nên không liệt kê được repo của bạn. Nhập tên người dùng GitHub để xem repo public, hoặc nhập owner/repo thủ công, hoặc cấu hình GITHUB_TOKEN trên server.",
    );
  }
  const raw = await githubFetch(
    "/user/repos?per_page=100&sort=updated",
    "Liệt kê repo của bạn",
  );
  if (!Array.isArray(raw)) throw new Error("Dữ liệu repo từ GitHub sai định dạng.");
  return raw.map(toRepo);
}

/** Lấy nhánh mặc định của repo (để `getTree` không cần branch vẫn chạy). */
export async function getDefaultBranch(
  owner: string,
  repo: string,
): Promise<string> {
  validateName(owner, "Owner");
  validateName(repo, "Tên repo");
  const raw = await githubFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    "Lấy thông tin repo",
  );
  return toRepo(raw).defaultBranch;
}

/**
 * Lấy cây thư mục của repo (đệ quy, một lần gọi).
 * Repo rất lớn (>100.000 mục) GitHub sẽ trả 422 — khi đó UI báo rõ và
 * người dùng nên xem theo từng thư mục nhỏ hơn.
 */
export async function getTree(
  owner: string,
  repo: string,
  branch?: string,
): Promise<GitHubTreeItem[]> {
  validateName(owner, "Owner");
  validateName(repo, "Tên repo");
  const ref = branch?.trim() || (await getDefaultBranch(owner, repo));
  const raw = await githubFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
    "Lấy cây thư mục repo",
  );
  if (!isRecord(raw) || !Array.isArray(raw.tree)) {
    throw new Error("Dữ liệu cây thư mục từ GitHub sai định dạng.");
  }
  const items: GitHubTreeItem[] = [];
  for (const entry of raw.tree) {
    if (!isRecord(entry) || typeof entry.path !== "string") continue;
    if (entry.type === "blob" || entry.type === "tree") {
      items.push({
        path: entry.path,
        type: entry.type,
        size: typeof entry.size === "number" ? entry.size : undefined,
      });
    }
  }
  // Sắp xếp: thư mục trước, rồi theo tên — để FileTree hiển thị gọn.
  items.sort((a, b) => {
    if (a.type !== b.type) return a.type === "tree" ? -1 : 1;
    return a.path.localeCompare(b.path);
  });
  return items;
}

/** Giới hạn file đọc qua API: 1 MB (file lớn hơn thì báo rõ, không tải). */
export const MAX_FILE_BYTES = 1_000_000;

/**
 * Lấy nội dung một file (giải mã base64 mà GitHub trả về).
 * Trỏ tới thư mục thì GitHub trả mảng — hàm này ném lỗi tiếng Việt rõ ràng.
 */
export async function getFileContent(
  owner: string,
  repo: string,
  path: string,
  branch?: string,
): Promise<GitHubFile> {
  validateName(owner, "Owner");
  validateName(repo, "Tên repo");
  validatePath(path);
  const ref = branch?.trim();
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const raw = await githubFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path
      .split("/")
      .map(encodeURIComponent)
      .join("/")}${query}`,
    "Lấy nội dung file",
  );
  if (Array.isArray(raw)) {
    throw new GitHubApiError(
      400,
      "BAD_REQUEST",
      `"${path}" là thư mục, không phải file. Chọn một file trong cây thư mục để xem.`,
    );
  }
  if (!isRecord(raw) || raw.type !== "file" || typeof raw.content !== "string") {
    throw new GitHubApiError(
      404,
      "NOT_FOUND",
      `Không đọc được file "${path}" — có thể file không tồn tại hoặc là file nhị phân.`,
    );
  }
  const size = typeof raw.size === "number" ? raw.size : 0;
  if (size > MAX_FILE_BYTES) {
    throw new GitHubApiError(
      413,
      "FILE_TOO_LARGE",
      `File "${path}" quá lớn (${(size / 1_000_000).toFixed(1)} MB, giới hạn 1 MB) nên không tải về xem được.`,
    );
  }
  const content = Buffer.from(raw.content.replace(/\s/g, ""), "base64").toString("utf-8");
  return {
    path,
    content,
    size,
    sha: typeof raw.sha === "string" ? raw.sha : "",
  };
}

/**
 * Tìm code trong repo (GitHub code search). KHÔNG bắt buộc dùng — chỉ là
 * tiện ích thêm. Yêu cầu GITHUB_TOKEN (GitHub không cho search code ẩn danh)
 * và chỉ tìm được trong repo mà token có quyền đọc.
 */
export async function searchCode(
  query: string,
  owner?: string,
  repo?: string,
): Promise<Array<{ path: string; repoFullName: string; htmlUrl: string }>> {
  const q = query.trim();
  if (!q) {
    throw new GitHubApiError(400, "BAD_REQUEST", "Nhập từ khóa để tìm trong code.");
  }
  if (!getToken()) {
    throw new GitHubApiError(
      503,
      "NOT_CONFIGURED",
      "Tìm code cần GITHUB_TOKEN (GitHub không cho tìm code ẩn danh).",
    );
  }
  let fullQuery = q;
  if (owner?.trim()) {
    validateName(owner.trim(), "Owner");
    fullQuery += ` repo:${owner.trim()}${repo?.trim() ? `/${repo.trim()}` : ""}`;
    if (repo?.trim()) validateName(repo.trim(), "Tên repo");
  }
  const raw = await githubFetch(
    `/search/code?q=${encodeURIComponent(fullQuery)}&per_page=20`,
    "Tìm code",
  );
  if (!isRecord(raw) || !Array.isArray(raw.items)) {
    throw new Error("Dữ liệu tìm kiếm từ GitHub sai định dạng.");
  }
  const results: Array<{ path: string; repoFullName: string; htmlUrl: string }> = [];
  for (const item of raw.items) {
    if (!isRecord(item)) continue;
    const repository = isRecord(item.repository)
      ? String(item.repository.full_name ?? "")
      : "";
    results.push({
      path: typeof item.path === "string" ? item.path : "",
      repoFullName: repository,
      htmlUrl: typeof item.html_url === "string" ? item.html_url : "",
    });
  }
  return results;
}
