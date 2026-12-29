const BARS = [
  "toolbar",
  "context",
  "palette",
  "selection-menu",
  "list-menu",
  "text-tools",
  "text-alignment",
  "zoom",
  "presenter",
  "more",
]
  .map((name) => `.atlasweave-${name}`)
  .concat(".atlasweave-card-editor > header")
  .join();
/** Pointer rest before the first tip, and how long the next ones skip it. */
const REST = 450;
const WARM = 400;
const GAP = 8;

/** "Duplicate card (⌘D)" reads "Duplicate card: ⌘ + D" on the tip. */
export function tooltipText(title, { key = "", mac = true } = {}) {
  const [, name, shortcut = key] = /^(.*?)(?: \((.+)\))?$/s.exec(title);
  if (!shortcut) return name;
  const keys = shortcut
    .replace(/Shift\+/g, "⇧")
    .replace(/[⌘⇧](?=.)/g, "$& + ")
    .replace(/⌘/g, mac ? "⌘" : "Ctrl")
    .replace(/⇧/g, mac ? "⇧" : "Shift");
  return `${name}: ${keys}`;
}

/** One tip for every toolbar, in place of the browser's own title popup. */
export function createTooltips({ doc, root, on }) {
  const view = doc.defaultView,
    mac = /mac|iphone|ipad/i.test(view.navigator.platform),
    tip = doc.createElement("div");
  tip.className = "atlasweave-tooltip";
  tip.setAttribute("aria-hidden", "true");
  tip.hidden = true;
  root.append(tip);
  let owner = null,
    title = "",
    timer = 0,
    shownAt = -Infinity;
  const hide = () => {
    view.clearTimeout(timer);
    if (!tip.hidden) shownAt = view.performance.now();
    tip.hidden = true;
  };
  const leave = () => {
    hide();
    // The title goes back unless the control was renamed meanwhile.
    if (owner && !owner.title) owner.title = title;
    owner = null;
  };
  const show = () => {
    if (!owner?.isConnected || !owner.offsetWidth) return;
    tip.textContent = tooltipText(title, { key: owner.dataset.key, mac });
    tip.hidden = false;
    const b = owner.getBoundingClientRect(),
      host = root.getBoundingClientRect(),
      bar = owner.closest(BARS).getBoundingClientRect(),
      width = tip.offsetWidth,
      height = tip.offsetHeight,
      upright = bar.height > bar.width && owner.closest(".atlasweave-toolbar");
    let x = b.left + b.width / 2 - width / 2,
      y = b.top - height - GAP;
    if (upright) {
      x = bar.right + GAP;
      y = b.top + b.height / 2 - height / 2;
    } else if (
      y < host.top + 4 ||
      // Below a menu that opened downward, so its toolbar stays readable.
      (owner.closest(".atlasweave-selection-menu") &&
        bar.bottom + GAP + height < host.bottom)
    )
      y = bar.bottom + GAP;
    x = Math.max(host.left + 4, Math.min(host.right - width - 4, x));
    tip.style.left = `${x - host.left}px`;
    tip.style.top = `${y - host.top}px`;
  };
  const enter = (target, wait) => {
    const next = target.closest?.("[title]");
    if (!next || next === owner || !next.closest(BARS)) return;
    leave();
    owner = next;
    title = next.title;
    next.removeAttribute("title");
    const warm = view.performance.now() - shownAt < WARM;
    timer = view.setTimeout(show, warm ? 0 : wait);
  };
  on(root, "pointerover", (e) => {
    if (owner && !owner.contains(e.target)) leave();
    if (e.pointerType !== "touch") enter(e.target, REST);
  });
  on(root, "pointerleave", leave);
  on(root, "focusin", (e) => {
    if (e.target.matches(":focus-visible")) enter(e.target, 0);
  });
  on(root, "focusout", (e) => {
    if (e.target === owner) leave();
  });
  for (const type of ["pointerdown", "keydown", "wheel"])
    on(root, type, hide, { capture: true, passive: true });
  return { hide };
}
