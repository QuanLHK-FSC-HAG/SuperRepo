import { RESEARCH_ITEM_TYPE_LABELS, type ResearchItemType } from "@/lib/education/types";
import { Badge } from "@/components/ui/badge";

const BADGE_VARIANTS: Record<
  ResearchItemType,
  "default" | "secondary" | "outline" | "destructive"
> = {
  document: "default",
  question: "secondary",
  matrix: "outline",
  note: "secondary",
  task: "destructive",
};

export function ItemTypeBadge({ type }: { type: ResearchItemType }) {
  return (
    <Badge variant={BADGE_VARIANTS[type]}>
      {RESEARCH_ITEM_TYPE_LABELS[type]}
    </Badge>
  );
}
