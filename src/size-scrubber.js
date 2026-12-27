import { TEXT_SIZE, textSize } from "./model.js";

/**
 * A number field that also scrubs: press and drag sideways to change the value,
 * click to type it. `onPreview` runs during a drag, `onCommit` once per drag or
 * typed value, so every adjustment is a single change.
 */
export function createSizeScrubber(
  doc,
  { label, className, on, value, onPreview, onCommit, onStart },
) {
  const field = doc.createElement("input");
  field.type = "number";
  field.min = String(TEXT_SIZE.min);
  field.max = String(TEXT_SIZE.max);
  field.step = "1";
  field.className = `atlasweave-size-scrubber ${className}`;
  field.setAttribute("aria-label", label);
  field.title = `${label}. Drag sideways or type a size.`;
  let drag = null,
    saved = "";
  const set = (next) => {
    saved = next === null ? "" : String(textSize(next));
    field.value = saved;
    field.placeholder = next === null ? "Mixed" : "";
  };
  set(value);
  const settle = (cancel = false) => {
    if (!drag) return;
    const { moved, origin } = drag;
    drag = null;
    if (!moved) return;
    if (cancel) {
      field.value = saved = origin;
      if (origin) onPreview?.(Number(origin));
      return;
    }
    saved = field.value;
    onCommit(Number(saved));
  };
  on(field, "pointerdown", (event) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    onStart?.();
    drag = {
      x: event.clientX,
      from: Number(field.value) || 16,
      origin: field.value,
      moved: false,
    };
    field.setPointerCapture(event.pointerId);
  });
  on(field, "pointermove", (event) => {
    if (!drag) return;
    const delta = event.clientX - drag.x;
    if (!drag.moved && Math.abs(delta) < 4) return;
    drag.moved = true;
    const next = textSize(drag.from + Math.round(delta / 3));
    if (String(next) === field.value) return;
    field.value = String(next);
    onPreview?.(next);
  });
  on(field, "pointerup", () => settle());
  on(field, "pointercancel", () => settle(true));
  on(field, "lostpointercapture", () => settle());
  const commitTyped = () => {
    if (drag || field.value === saved) return;
    if (!field.value) {
      field.value = saved;
      return;
    }
    set(Number(field.value));
    onCommit(Number(saved));
  };
  on(field, "change", commitTyped);
  on(field, "keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      commitTyped();
    } else if (event.key !== "Escape") event.stopPropagation();
  });
  return { field, set };
}
