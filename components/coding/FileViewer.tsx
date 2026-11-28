/**
 * components/coding/FileViewer.tsx — Xem file dạng text thuần.
 * Tô sáng đơn giản: hiển thị trong <pre> kèm số dòng, chưa dùng thư viện
 * highlight (giữ bundle nhẹ, đủ đọc code). File nhị phân / quá lớn đã bị
 * chặn ở API nên không tới được đây.
 */
"use client";

export function FileViewer({ path, content }: { path: string; content: string }) {
  const lines = content.split("\n");
  return (
    <div className="overflow-x-auto rounded-md border bg-muted/30">
      <div className="border-b px-3 py-1.5 text-xs text-muted-foreground">
        {path} · {lines.length.toLocaleString("vi-VN")} dòng ·{" "}
        {new Blob([content]).size.toLocaleString("vi-VN")} byte
      </div>
      <pre className="max-h-[560px] overflow-auto p-3 text-xs leading-5">
        {lines.map((line, index) => (
          <div key={index} className="flex">
            <span className="w-10 shrink-0 select-none pr-3 text-right text-muted-foreground">
              {index + 1}
            </span>
            <code className="whitespace-pre">{line || " "}</code>
          </div>
        ))}
      </pre>
    </div>
  );
}
