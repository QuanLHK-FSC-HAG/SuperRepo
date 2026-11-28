import { useState } from "react";
import { Search } from "lucide-react";

import type { MemoryItem } from "@/lib/adapters/memory/mem0";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function MemorySearch({
  results,
  loading,
  disabled,
  onSearch,
}: {
  results: MemoryItem[];
  loading: boolean;
  disabled: boolean;
  onSearch: (query: string) => void;
}) {
  const [query, setQuery] = useState("");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Tìm kiếm ký ức</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSearch(query.trim());
          }}
        >
          <Input
            value={query}
            placeholder="Ví dụ: sở thích của tôi, dự án đang làm…"
            disabled={disabled || loading}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button type="submit" disabled={disabled || loading}>
            <Search className="h-4 w-4" />
            {loading ? "Đang tìm…" : "Tìm"}
          </Button>
        </form>

        {results.length === 0 && !loading && (
          <p className="text-sm text-muted-foreground">
            {disabled
              ? "Memory chưa bật nên chưa tìm được ký ức nào."
              : "Chưa có kết quả. Thử từ khóa khác hoặc thêm ký ức mới bên dưới."}
          </p>
        )}

        <ul className="space-y-2">
          {results.map((item) => (
            <li key={item.id} className="rounded-md border p-3">
              <p className="text-sm">{item.memory}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {typeof item.score === "number" && `Độ liên quan: ${item.score.toFixed(2)} · `}
                {item.createdAt
                  ? new Date(item.createdAt).toLocaleString("vi-VN")
                  : "Không rõ thời gian"}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
