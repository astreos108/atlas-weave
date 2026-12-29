/** What a new user learns first. Each step ends when the board shows it. */
export const GUIDE_STEPS = [
  {
    id: "add",
    name: "Add a shape",
    how: "Double-click an open area, then type.",
  },
  { id: "move", name: "Move it", how: "Drag the shape to a new place." },
  {
    id: "edit",
    name: "Change its text",
    how: "Double-click the shape, then type.",
  },
  {
    id: "connect",
    name: "Connect a new idea",
    how: "Click a shape, then press Tab.",
  },
];

/**
 * The steps that one board change completes. `fresh` is the first text of a
 * new shape, which belongs to adding it.
 */
export function stepsShown(before, after, { fresh = false } = {}) {
  if (!before || !after) return [];
  const old = new Map(before.nodes.map((n) => [n.id, n])),
    kept = after.nodes.filter((n) => old.has(n.id)),
    added = kept.length < after.nodes.length,
    renamed = kept.some((n) => n.label !== old.get(n.id).label),
    moved = kept.some((n) => {
      const a = old.get(n.id).position,
        b = n.position;
      return a && b && (a.x !== b.x || a.y !== b.y);
    });
  const steps = [];
  if (added) steps.push("add");
  // Adding or retyping a shape can shift others; that is not a move.
  if (moved && !added && !renamed) steps.push("move");
  if (renamed && !fresh) steps.push("edit");
  if (after.edges.length > before.edges.length) steps.push("connect");
  return steps;
}

/** A small card beside the board that follows what the user does. */
export function createGuide({ doc, $, canvas, guide, save, announce }) {
  const el = $(".atlasweave-guide"),
    mac = /mac|iphone|ipad/i.test(doc.defaultView.navigator.platform);
  let steps = new Set(guide?.steps),
    // Without a stored state the guide waits until someone asks for it.
    open = !!guide && !guide.done,
    complete = false,
    editable = false;
  const make = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = `atlasweave-guide-${className}`;
    if (text) node.textContent = text;
    return node;
  };
  function draw() {
    el.hidden = !open || !editable;
    if (el.hidden) return;
    const heading = $(".atlasweave-guide-title"),
      body = $(".atlasweave-guide-body"),
      close = $("[data-action=close-guide]");
    if (complete) {
      heading.textContent = "You know the basics";
      body.replaceChildren(
        make(
          "p",
          "",
          `Press ${mac ? "⌘Z" : "Ctrl+Z"} to undo. Click a shape to change its color and type.`,
        ),
        make("p", "", "The ⋯ button has import, export and this guide."),
      );
      close.textContent = "Done";
      return;
    }
    heading.textContent = "Learn the board";
    const current = GUIDE_STEPS.find((s) => !steps.has(s.id)),
      list = make("ol", "steps");
    for (const step of GUIDE_STEPS) {
      const item = make("li"),
        done = steps.has(step.id);
      item.dataset.step = step.id;
      item.dataset.state = done
        ? "done"
        : step === current
          ? "current"
          : "next";
      item.append(make("span", "name", step.name));
      if (done) item.append(make("span", "said", " (done)"));
      if (step === current) {
        item.setAttribute("aria-current", "step");
        item.append(make("span", "how", step.how));
      }
      list.append(item);
    }
    body.replaceChildren(list);
    close.textContent = "Skip";
  }
  const store = (done) => save?.({ steps: [...steps], done });
  return {
    /** Only boards with editable shapes can be used to practice. */
    setEditable(value) {
      if (editable === value) return;
      editable = value;
      draw();
    },
    note(before, after, options) {
      if (!open || complete) return;
      const size = steps.size;
      for (const step of stepsShown(before, after, options)) steps.add(step);
      if (steps.size === size) return;
      complete = GUIDE_STEPS.every((s) => steps.has(s.id));
      draw();
      store(complete);
    },
    show() {
      steps = new Set();
      open = true;
      complete = false;
      draw();
      store(false);
      if (!editable) announce("Open a board with shapes to use the guide.");
    },
    close() {
      const skipped = !complete;
      open = false;
      draw();
      canvas.focus({ preventScroll: true });
      if (!skipped) return;
      store(true);
      announce("Guide closed. Open it again from the ⋯ button.");
    },
    /** Progress made on another open board. */
    sync(next) {
      // The last words stay on the board where the guide was finished.
      if (complete && next.done) return;
      steps = new Set(next.steps);
      open = !next.done;
      complete = false;
      draw();
    },
  };
}
