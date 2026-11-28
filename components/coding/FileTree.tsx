/**
 * components/coding/FileTree.tsx — Cây thư mục repo (xây từ danh sách phẳng
 * mà GitHub trả về). Thư mục gấp/mở được; file bấm để xem nội dung.
 */
"use client";

import { useMemo, useState } from "react";
import { ChevronRight, FileCode2, Folder, FolderOpen } from "lucide-react";

import { cn } from "@/lib/utils";
import type { GitHubTreeItem } from "./types";

interface TreeNode {
  name: string;
  path: string;
  type: "blob" | "tree";
  children: TreeNode[];
}

/** Dựng cây lồng nhau từ danh sách phẳng `path` của GitHub. */
function buildTree(items: GitHubTreeItem[]): TreeNode[] {
  const root: TreeNode[] = [];
  const byPath = new Map<string, TreeNode>();
  const sorted = [...items].sort((a, b) => a.path.localeCompare(b.path));
  for (const item of sorted) {
    const parts = item.path.split("/");
    const name = parts[parts.length - 1];
    const node: TreeNode = { name, path: item.path, type: item.type, children: [] };
    byPath.set(item.path, node);
    if (parts.length === 1) {
      root.push(node);
    } else {
      const parent = byPath.get(parts.slice(0, -1).join("/"));
      if (parent) parent.children.push(node);
      else root.push(node);
    }
  }
  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "tree" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) sortNodes(node.children);
  };
  sortNodes(root);
  return root;
}

function TreeRow({
  node,
  depth,
  selectedPath,
  openDirs,
  onToggleDir,
  onSelectFile,
}: {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  openDirs: Set<string>;
  onToggleDir: (path: string) => void;
  onSelectFile: (path: string) => void;
}) {
  const isOpen = openDirs.has(node.path);
  if (node.type === "tree") {
    return (
      <li>
        <button
          type="button"
          onClick={() => onToggleDir(node.path)}
          className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-accent"
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
        >
          <ChevronRight
            className={cn("h-3.5 w-3.5 shrink-0 transition-transform", isOpen && "rotate-90")}
          />
          {isOpen ? (
            <FolderOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>
        {isOpen && node.children.length > 0 && (
          <ul>
            {node.children.map((child) => (
              <TreeRow
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedPath={selectedPath}
                openDirs={openDirs}
                onToggleDir={onToggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
          </ul>
        )}
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelectFile(node.path)}
        className={cn(
          "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-accent",
          selectedPath === node.path && "bg-accent font-medium",
        )}
        style={{ paddingLeft: `${depth * 14 + 26}px` }}
      >
        <FileCode2 className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{node.name}</span>
      </button>
    </li>
  );
}

export function FileTree({
  items,
  selectedPath,
  onSelectFile,
}: {
  items: GitHubTreeItem[];
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
}) {
  const [openDirs, setOpenDirs] = useState<Set<string>>(new Set());
  const tree = useMemo(() => buildTree(items), [items]);

  function toggleDir(path: string) {
    setOpenDirs((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Repo này chưa có file nào.</p>;
  }

  return (
    <ul className="max-h-[480px] overflow-y-auto">
      {tree.map((node) => (
        <TreeRow
          key={node.path}
          node={node}
          depth={0}
          selectedPath={selectedPath}
          openDirs={openDirs}
          onToggleDir={toggleDir}
          onSelectFile={onSelectFile}
        />
      ))}
    </ul>
  );
}
