import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";

// Native details elements, so the answers open without JavaScript.
export function Questions({ items }) {
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      {items.map(([question, answer]) => (
        <Card as="details" key={question} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-4 font-medium hover:bg-secondary focus-visible:-outline-offset-2">
            {question}
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="px-5 pb-5 leading-7 text-muted-foreground">{answer}</p>
        </Card>
      ))}
    </div>
  );
}
