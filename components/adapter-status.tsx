import { Badge } from "@/components/ui/badge";
import { statusLabelVi, type AdapterStatus } from "@/lib/adapters/types";
import { cn } from "@/lib/utils";

const variantByStatus: Record<AdapterStatus, "default" | "secondary" | "destructive" | "outline"> =
  {
    configured: "default",
    "not-configured": "secondary",
    "unsupported-on-vercel": "destructive",
  };

/** Huy hiệu hiển thị trạng thái cấu hình của một adapter/module. */
export function AdapterStatusBadge({
  status,
  className,
}: {
  status: AdapterStatus;
  className?: string;
}) {
  return (
    <Badge variant={variantByStatus[status]} className={cn(className)}>
      {statusLabelVi(status)}
    </Badge>
  );
}
