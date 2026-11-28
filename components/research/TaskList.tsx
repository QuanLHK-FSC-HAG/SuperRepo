import { RESEARCH_DEPTH_LABELS, type ResearchTask } from "@/lib/adapters/research/gpt-researcher";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const statusVariant: Record<
  ResearchTask["status"],
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "outline",
  running: "default",
  completed: "secondary",
  failed: "destructive",
};

const statusLabel: Record<ResearchTask["status"], string> = {
  pending: "Chờ chạy",
  running: "Đang nghiên cứu",
  completed: "Hoàn thành",
  failed: "Thất bại",
};

export function TaskList({
  tasks,
  selectedId,
  onSelect,
}: {
  tasks: ResearchTask[];
  selectedId: string | null;
  onSelect: (task: ResearchTask) => void;
}) {
  if (tasks.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Chưa có tác vụ nghiên cứu nào. Nhập chủ đề ở trên và bấm “Bắt đầu nghiên cứu”.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Danh sách tác vụ ({tasks.length})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {tasks.map((task) => (
          <button
            key={task.id}
            type="button"
            onClick={() => onSelect(task)}
            className={cn(
              "w-full rounded-md border p-3 text-left transition-colors hover:bg-accent",
              selectedId === task.id && "border-primary bg-accent",
            )}
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{task.topic}</span>
              <Badge variant={statusVariant[task.status]}>{statusLabel[task.status]}</Badge>
              <Badge variant="outline">{RESEARCH_DEPTH_LABELS[task.depth]}</Badge>
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {new Date(task.createdAt).toLocaleString("vi-VN")}
              {task.sources.length > 0 && ` · ${task.sources.length} nguồn`}
              {task.error ? ` · ${task.error}` : ""}
            </span>
          </button>
        ))}
      </CardContent>
    </Card>
  );
}
