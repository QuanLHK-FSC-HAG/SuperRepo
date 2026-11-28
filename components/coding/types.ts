/**
 * components/coding/types.ts — Kiểu dữ liệu dùng chung cho UI Coding.
 * Chỉ là kiểu (type-only import từ lib server) nên an toàn cho client component.
 */

import type { GitHubRepo, GitHubTreeItem } from "@/lib/github/client";
import type { ProjectRecord } from "@/lib/db";

export type { GitHubRepo, GitHubTreeItem, ProjectRecord };

/** Repo đang chọn trong workspace Coding. */
export interface SelectedRepo {
  owner: string;
  repo: string;
}
