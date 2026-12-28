import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyBoard({ name, source }) {
  const [state, setState] = useState("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 4000);
  };
  return (
    <>
      <Button type="button" variant="outline" onClick={copy}>
        {state === "done" ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
        Copy as text<span className="sr-only">: {name}</span>
      </Button>
      <span className="copy-status" role="status">
        {state === "done" && "Copied. Paste it on an empty board."}
        {state === "failed" && "Your browser blocked the copy. Download the board instead."}
      </span>
    </>
  );
}
