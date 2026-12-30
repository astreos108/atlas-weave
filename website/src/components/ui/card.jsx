// Adapted from the shadcn/ui Card component (MIT).
import { cn } from "@/lib/utils";

export function Card({ as: Comp = "div", className, ...props }) {
  return <Comp className={cn("overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm", className)} {...props} />;
}
