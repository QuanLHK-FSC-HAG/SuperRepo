import { FolderKanban } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { vi } from "@/lib/i18n/vi";

export default function ProjectsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <FolderKanban className="h-6 w-6" />
        <h1 className="text-2xl font-bold tracking-tight">{vi.modules.projects.name}</h1>
        <Badge variant="secondary">{vi.status.notConfigured}</Badge>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{vi.placeholder.title}</CardTitle>
          <CardDescription>{vi.modules.projects.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>{vi.placeholder.description}</p>
          <p>
            Dự kiến: dữ liệu dự án lưu trên Google Sheets (database của SuperRepo)
            ({vi.status.laterPhase}).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
