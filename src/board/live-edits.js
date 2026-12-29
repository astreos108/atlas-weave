import { matchEdges } from "../domain/concurrent-edits.js";
import { summarizeChange } from "../domain/change-summary.js";

/** How long an edit waits for the person to finish what they are holding. */
const PATIENCE = 10000;

/**
 * Edits an assistant makes while a person is on the board. They join the same
 * document, history and save queue. The person keeps their selection, view,
 * open editor and focus.
 */
export function createLiveEdits({
  board,
  win,
  canvas,
  isBusy,
  ready,
  commit,
  flush,
  fit,
  isFitted,
  toLocal,
  announce,
}) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  async function untilIdle() {
    await ready();
    const deadline = Date.now() + PATIENCE;
    while (isBusy()) {
      if (board.disposed) break;
      if (Date.now() > deadline)
        throw new Error(
          "The person is in the middle of a change on this board. Try again in a moment",
        );
      await new Promise((resolve) => win.setTimeout(resolve, 40));
    }
    if (board.disposed) throw new Error("The board was closed");
  }

  /** Geometry that only exists on screen, for shapes nobody has moved yet. */
  function withGeometry(model) {
    if (!model || !board.layout) return model;
    const next = structuredClone(model);
    for (const n of next.nodes) {
      const at = board.layout.nodes.get(n.id);
      if (!at) continue;
      n.position ??= { x: at.x, y: at.y };
      // An open editor may have stretched its shape; that is not saved yet.
      const { width, height } =
        (board.editing?.id === n.id && board.editing.originalSize) || at;
      n.size ??= { width, height };
    }
    return next;
  }

  /** The person's unfinished text wins over an edit to the same object. */
  function protectOpenEditor(before, after, pairs) {
    const typing = () =>
      new Error(
        "The person is typing there. Leave it alone, or try again when they finish",
      );
    const { editing, cardEditing } = board;
    if (!editing && !cardEditing) return;
    if (!before || !after || after.nodes.some((n) => !n.position))
      throw typing();
    const id = editing?.id || cardEditing;
    if (id) {
      const find = (m) => m.nodes.find((n) => n.id === id);
      if (!same(find(before), find(after))) throw typing();
    } else if (
      !same(
        before.edges[editing.edgeIndex],
        after.edges[pairs[editing.edgeIndex]],
      )
    )
      throw typing();
  }

  function outOfView() {
    const b = board.layout?.bounds();
    if (!b) return false;
    const from = toLocal({ x: b.x, y: b.y }),
      to = toLocal({ x: b.x + b.width, y: b.y + b.height });
    return (
      from.x < 0 ||
      from.y < 0 ||
      to.x > canvas.clientWidth ||
      to.y > canvas.clientHeight
    );
  }

  /** New shapes arrive one after another, each followed by its connections. */
  function showArrival(before, after, addedEdges) {
    if (
      !board.layout ||
      !before ||
      !after ||
      win.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const old = new Map(before.nodes.map((n) => [n.id, n]));
    const added = after.nodes.filter((n) => !old.has(n.id));
    const step = Math.min(90, 1200 / Math.max(1, added.length));
    const order = new Map(added.map((n, i) => [n.id, i * step]));
    const appear = (el, delay, from = 0) =>
      el?.animate([{ opacity: from }, { opacity: 1 }], {
        duration: 260,
        delay,
        easing: "ease-out",
        fill: "backwards",
      });
    for (const n of after.nodes)
      if (order.has(n.id))
        appear(board.layout.nodes.get(n.id)?.el, order.get(n.id));
      else if (!same(old.get(n.id), n) && board.editing?.id !== n.id)
        appear(board.layout.nodes.get(n.id)?.el, 0, 0.35);
    for (const index of addedEdges) {
      const { from, to } = after.edges[index];
      const delay =
        Math.max(order.get(from) || 0, order.get(to) || 0) + step / 2;
      const link = board.layout.links[index];
      appear(link?.path.parentElement, delay);
      appear(link?.label?.parentElement, delay);
    }
  }

  /**
   * `make(source, model)` returns the next source. It runs without a pause
   * between reading the board and changing it, so nothing can slip in between.
   */
  async function apply(make) {
    await flush();
    await untilIdle();
    const before = board.model,
      wasEmpty = !before?.nodes.length,
      follow =
        (wasEmpty || isFitted()) &&
        !board.editing &&
        !board.cardEditing &&
        !board.presenting;
    const next = make(board.source, withGeometry(before));
    if (next === board.source) return;
    const after = board.parse(next);
    const { pairs, added } =
      before && after
        ? matchEdges(before.edges, after.edges)
        : { pairs: [], added: [] };
    protectOpenEditor(withGeometry(before), after, pairs);
    // What the person has selected stays selected while it exists.
    const kept = (id) => after?.nodes.some((n) => n.id === id);
    board.selection = new Set([...board.selection].filter(kept));
    if (!kept(board.selected)) board.selected = null;
    if (!kept(board.hoveredNode)) board.hoveredNode = null;
    if (!kept(board.keyboardConnect)) board.keyboardConnect = null;
    if (board.selectedEdge !== null)
      board.selectedEdge = pairs[board.selectedEdge] ?? null;
    if (board.editing && board.editing.edgeIndex != null)
      board.editing.edgeIndex = pairs[board.editing.edgeIndex];
    const rendered = commit(next);
    announce(`Assistant ${summarizeChange(before, after).text}`);
    await rendered;
    if (board.disposed) return;
    if (follow && outOfView()) fit();
    showArrival(before, after, added);
    await flush();
  }
  return { apply };
}
