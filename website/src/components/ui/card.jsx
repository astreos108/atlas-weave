// Adapted from the shadcn/ui Card component (MIT).
import { cn } from "@/lib/utils";
function Card({ className, ...props }) { return <div data-slot="card" className={cn("card", className)} {...props} />; }
function CardContent({ className, ...props }) { return <div data-slot="card-content" className={cn("card-content", className)} {...props} />; }
export { Card, CardContent };
