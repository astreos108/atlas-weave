import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { links } from "@/content/links";

function Brand({ root }) {
  return (
    <a className="flex items-center gap-2 text-base font-semibold tracking-tight" href={root || "./"}>
      <img src={`${root}favicon.svg`} width="36" height="36" alt="" />
      AtlasWeave
    </a>
  );
}

const footer = [
  ["Community plugin page", links.install],
  ["Documentation", links.docs],
  ["Latest release", links.release],
  ["Report a problem", links.issues],
  ["Security policy", links.security],
  ["MIT license", links.license],
  ["Support on Ko-fi", links.support],
];

export function SiteFrame({ root, children }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const nav = [
    ["How it works", `${root}#how`],
    ["Starter boards", `${root}templates/`],
    ["Your files", `${root}#files`],
    ["Install", `${root}#install`],
    ["GitHub", links.repo],
  ];
  useEffect(() => {
    if (!open) return;
    const close = (event) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  return (
    <>
      <a className="fixed -top-20 left-4 z-50 rounded-md border bg-background px-4 py-2 text-sm font-medium focus:top-3" href="#main">Skip to content</a>
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="wrap flex h-16 items-center gap-8">
          <Brand root={root} />
          <nav className="hidden gap-1 text-sm font-medium md:flex" aria-label="Main">
            {nav.map(([label, href]) => <a key={label} className="rounded-md px-3 py-2 text-muted-foreground hover:bg-secondary hover:text-foreground" href={href}>{label}</a>)}
          </nav>
          <Button asChild className="ml-auto max-md:hidden"><a href={links.install}>Get the plugin</a></Button>
          <Button ref={toggle} type="button" variant="ghost" size="icon" className="-mr-3 ml-auto [&_svg]:size-5 md:hidden" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            <span className="sr-only">Menu</span>
          </Button>
        </div>
        <nav id="menu" className="absolute inset-x-0 top-full border-b bg-background px-5 pb-3 shadow-sm md:hidden" aria-label="Menu" hidden={!open}>
          {[...nav, ["Get the plugin", links.install]].map(([label, href]) => <a key={label} className="block border-t py-3 font-medium first:border-t-0" href={href} onClick={() => setOpen(false)}>{label}</a>)}
        </nav>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="border-t">
        <div className="wrap grid gap-10 py-12 md:grid-cols-[1.3fr_1fr]">
          <div>
            <Brand root={root} />
            <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">Made by Prasanjit Sahoo. AtlasWeave is an independent project. It is not affiliated with Obsidian, Whimsical or Miro.</p>
          </div>
          <nav className="grid grid-cols-2 gap-x-6 text-sm" aria-label="Footer">
            {footer.map(([label, href]) => <a key={label} className="py-2 text-muted-foreground hover:text-foreground hover:underline" href={href}>{label}</a>)}
          </nav>
        </div>
      </footer>
    </>
  );
}
