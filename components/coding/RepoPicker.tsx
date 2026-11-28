/**
 * components/coding/RepoPicker.tsx — Chọn repo GitHub để xem.
 *
 * 3 cách chọn:
 *  1. Nhập trực tiếp owner/repo (repo public chạy ngay, không cần token).
 *  2. Nhập tên người dùng GitHub → liệt kê repo public của người đó.
 *  3. (Khi server đã cấu hình GITHUB_TOKEN) liệt kê repo của chính mình.
 */
"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { GitHubRepo, SelectedRepo } from "./types";

export function RepoPicker({
  initial,
  onSelect,
}: {
  initial: SelectedRepo;
  onSelect: (repo: SelectedRepo) => void;
}) {
  const [owner, setOwner] = useState(initial.owner);
  const [repo, setRepo] = useState(initial.repo);
  const [username, setUsername] = useState("");
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function listRepos(name?: string) {
    setLoading(true);
    setError(null);
    try {
      const query = name
        ? `?action=list-repos&username=${encodeURIComponent(name)}`
        : "?action=list-repos";
      const res = await fetch(`/api/coding/github${query}`);
      const data: unknown = await res.json();
      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : "Không liệt kê được repo.";
        throw new Error(message);
      }
      const list =
        data && typeof data === "object" && "repos" in data
          ? (data as { repos: GitHubRepo[] }).repos
          : [];
      setRepos(list);
      if (list.length === 0) {
        setError(
          name
            ? `Không tìm thấy repo public nào của "${name}".`
            : "Không tìm thấy repo nào.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không liệt kê được repo.");
    } finally {
      setLoading(false);
    }
  }

  function openRepo() {
    if (!owner.trim() || !repo.trim()) {
      setError("Nhập đầy đủ owner và tên repo (vd: QuanLHK-FSC-HAG / SuperRepo).");
      return;
    }
    setError(null);
    onSelect({ owner: owner.trim(), repo: repo.trim() });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="coding-owner">Owner</Label>
          <Input
            id="coding-owner"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            placeholder="vd: QuanLHK-FSC-HAG"
            autoComplete="off"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="coding-repo">Repo</Label>
          <Input
            id="coding-repo"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            placeholder="vd: SuperRepo"
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === "Enter") openRepo();
            }}
          />
        </div>
        <Button onClick={openRepo} disabled={loading}>
          Mở repo
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="coding-username">Hoặc liệt kê repo public của người dùng</Label>
          <Input
            id="coding-username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Tên người dùng GitHub"
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === "Enter") void listRepos(username.trim() || undefined);
            }}
          />
        </div>
        <Button
          variant="outline"
          onClick={() => void listRepos(username.trim() || undefined)}
          disabled={loading}
        >
          {username.trim() ? "Xem repo public" : "Xem repo của tôi"}
        </Button>
      </div>
      {!username.trim() && (
        <p className="text-xs text-muted-foreground">
          Nút &ldquo;Xem repo của tôi&rdquo; chỉ liệt kê được khi server đã cấu hình
          GITHUB_TOKEN — chưa có token thì nhập tên người dùng để xem repo public.
        </p>
      )}

      {loading && <p className="text-sm text-muted-foreground">Đang tải danh sách repo…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {repos.length > 0 && (
        <ul className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
          {repos.map((item) => (
            <li key={item.fullName}>
              <button
                type="button"
                className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
                onClick={() => {
                  setOwner(item.owner);
                  setRepo(item.name);
                  onSelect({ owner: item.owner, repo: item.name });
                }}
              >
                <span className="font-medium">{item.fullName}</span>
                {item.isPrivate && (
                  <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-xs">Riêng tư</span>
                )}
                {item.description && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.description}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
