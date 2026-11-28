/**
 * components/coding/DiffView.tsx — Hiển thị diff theo dòng (dùng
 * `lib/coding/diff.ts`): dòng thêm nền xanh, dòng xóa nền đỏ, dòng giữ
 * nguyên nền trung tính. Kèm tóm tắt +n/−n.
 */
"use client";

import { useMemo } from "react";

import { diffStats, simpleDiff } from "@/lib/coding/diff";
import { cn } from "@/lib/utils";

export function DiffView({ oldText, newText }: { oldText: string; newText: string }) {
  const diff = useMemo(() => simpleDiff(oldText, newText), [oldText, newText]);
  const stats = useMemo(() => diffStats(diff), [diff]);

  if (diff.length === 0) {
    return <p className="text-sm text-muted-foreground">Không có thay đổi nào.</p>;
  }

  return (
    <div className="space-y-2">
      <p className="text-sm">
        <span className="font-medium text-green-600 dark:text-green-400">
          +{stats.add} dòng thêm
        </span>
        {" · "}
        <span className="font-medium text-red-600 dark:text-red-400">
          −{stats.del} dòng xóa
        </span>
        {" · "}
        <span className="text-muted-foreground">{stats.same} dòng giữ nguyên</span>
      </p>
      <div className="overflow-x-auto rounded-md border">
        <pre className="max-h-[480px] overflow-auto p-3 text-xs leading-5">
          {diff.map((line, index) => (
            <div
              key={index}
              className={cn(
                "flex",
                line.type === "add" && "bg-green-500/10 text-green-900 dark:text-green-200",
                line.type === "del" && "bg-red-500/10 text-red-900 dark:text-red-200",
              )}
            >
              <span className="w-6 shrink-0 select-none pr-2 text-right text-muted-foreground">
                {line.type === "add" ? "+" : line.type === "del" ? "−" : " "}
              </span>
              <code className="whitespace-pre">{line.text || " "}</code>
            </div>
          ))}
        </pre>
      </div>
      <p className="text-xs text-muted-foreground">
        Đây chỉ là đề xuất — file trên GitHub không bị thay đổi. Sao chép nội dung mới
        rồi tự áp dụng/commit theo cách của bạn.
      </p>
    </div>
  );
}
