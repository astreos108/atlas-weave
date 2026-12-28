import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { links } from "@/content/links";

function Brand({ home }) {
  return (
    <a className="brand" href={home}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#63d8c7" />
            <stop offset="1" stopColor="#8580ed" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#brand)" />
        <g fill="none" stroke="#fff" strokeWidth="2.2">
          <rect x="6" y="6" width="9" height="9" rx="2" />
          <rect x="17" y="17" width="9" height="9" rx="2" />
          <path d="M10.5 15v3a3.5 3.5 0 0 0 3.5 3.5H17" />
        </g>
      </svg>
      AtlasWeave
    </a>
  );
}

export function SiteFrame({ root, children }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const home = root || "./";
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
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="wrap header-row">
          <Brand home={home} />
          <nav className="header-nav" aria-label="Main">
            {nav.map(([label, href]) => <a key={label} href={href}>{label}</a>)}
          </nav>
          <Button asChild size="small" className="header-cta"><a href={links.install}>Get the plugin</a></Button>
          <button ref={toggle} type="button" className="menu-toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            <span className="sr-only">Menu</span>
          </button>
        </div>
        <nav id="menu" className="menu wrap" aria-label="Menu" hidden={!open}>
          {nav.map(([label, href]) => <a key={label} href={href} onClick={() => setOpen(false)}>{label}</a>)}
          <a href={links.install}>Get the plugin</a>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <div className="wrap footer-row">
          <div>
            <Brand home={home} />
            <p>Made by Prasanjit Sahoo. AtlasWeave is an independent project. It is not affiliated with Obsidian, Whimsical or Miro.</p>
          </div>
          <nav aria-label="Footer">
            <a href={links.install}>Community plugin page</a>
            <a href={links.docs}>Documentation</a>
            <a href={links.release}>Latest release</a>
            <a href={links.issues}>Report a problem</a>
            <a href={links.security}>Security policy</a>
            <a href={links.license}>MIT license</a>
            <a href={links.support}>Support on Ko-fi</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
