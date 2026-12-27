import { setMarkup } from "../markup.js";
/** Keyboard behaviour shared by every small icon menu on the board. */
export function menuKeys(menu, event, close) {
  const items = [...menu.querySelectorAll("button:not([disabled])")];
  const at = items.indexOf(menu.ownerDocument.activeElement);
  const step = {
    ArrowDown: 1,
    ArrowRight: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
  }[event.key];
  if (event.key === "Escape") close();
  else if (step) items[(at + step + items.length) % items.length]?.focus();
  else if (event.key === "Home") items[0]?.focus();
  else if (event.key === "End") items.at(-1)?.focus();
  else {
    // Enter and Space keep their native meaning; nothing reaches the canvas.
    event.stopPropagation();
    return;
  }
  event.preventDefault();
  event.stopPropagation();
}
export function menuItem(doc, { role = "menuitem", label, markup, checked }) {
  const item = doc.createElement("button");
  item.type = "button";
  item.setAttribute("role", role);
  item.setAttribute("aria-label", label);
  item.title = label;
  if (checked !== undefined) item.setAttribute("aria-checked", String(checked));
  setMarkup(item, markup);
  return item;
}
