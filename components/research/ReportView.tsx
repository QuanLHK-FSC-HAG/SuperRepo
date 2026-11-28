import { Download } from "lucide-react";

import { RESEARCH_DEPTH_LABELS, type ResearchTask } from "@/lib/adapters/research/gpt-researcher";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function toMarkdown(task: ResearchTask): string {
  const lines = [
    `# Nghiên cứu: ${task.topic}`,
    "",
    `Độ sâu: ${RESEARCH_DEPTH_LABELS[task.depth]} · Tạo lúc: ${new Date(task.createdAt).toLocaleString("vi-VN")}`,
    "",
    task.report ?? "_Chưa có báo cáo._",
    "",
  ];
  if (task.sources.length > 0) {
    lines.push("## Nguồn tham khảo", "");
    for (const source of task.sources) {
      lines.push(`- [${source.title ?? source.url}](${source.url})`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function downloadMarkdown(task: ResearchTask): void {
  const blob = new Blob([toMarkdown(task)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `nghien-cuu-${task.id.slice(0, 8)}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportView({ task }: { task: ResearchTask }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{task.topic}</CardTitle>
            <CardDescription>
              Độ sâu: {RESEARCH_DEPTH_LABELS[task.depth]} ·{" "}
              {new Date(task.createdAt).toLocaleString("vi-VN")}
            </CardDescription>
          </div>
          {task.status === "completed" && task.report && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadMarkdown(task)}
            >
              <Download className="h-4 w-4" />
              Xuất báo cáo (.md)
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {task.status === "running" && (
          <p className="text-sm text-muted-foreground">
            Worker đang nghiên cứu… Quá trình này có thể mất vài phút, vui lòng chờ.
          </p>
        )}
        {task.status === "failed" && (
          <p className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm">
            Nghiên cứu thất bại: {task.error ?? "Worker báo lỗi."}
          </p>
        )}
        {task.report && (
          <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
            {task.report}
          </div>
        )}
        {task.sources.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">
              Nguồn tham khảo ({task.sources.length})
            </h3>
            <ul className="list-inside list-disc space-y-1 text-sm">
              {task.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {source.title ?? source.url}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
