import { gridLayers } from "../grid.js";
import {
  orderedPresentationNodes,
  setPresentationPosition,
} from "../domain/presentation-order.js";
export function createViewport({
  board,
  $,
  root,
  canvas,
  diagram,
  transform,
  on,
  finishText,
  positionEditor,
  onView,
  placeControls,
  positionCardEditor,
  highlight,
  hideMenus,
  selectionControls,
  change,
}) {
  function toWorld(x, y) {
    return new DOMPoint(x, y).matrixTransform(
      diagram.querySelector("svg").getScreenCTM().inverse(),
    );
  }
  /** Where a board point is headed on screen, even while a zoom is moving. */
  function toLocal(p) {
    return {
      x: p.x * board.zoom + board.pan.x,
      y: p.y * board.zoom + board.pan.y,
    };
  }

  function view() {
    // Controls are measured on screen, so a zoom still in motion would put them
    // where the cards were a moment ago.
    for (const motion of transform.getAnimations()) motion.cancel();
    transform.style.transform = `translate(${board.pan.x}px,${board.pan.y}px) scale(${board.zoom})`;
    $(".atlasweave-percent").textContent = `${Math.round(board.zoom * 100)}%`;
    const layers = gridLayers(board.zoom, board.pan),
      color = getComputedStyle(root).getPropertyValue("--grid").trim();
    const visibleLayers = root.dataset.grid === "false" ? [] : layers;
    canvas.style.backgroundImage = visibleLayers
      .map(
        (l) =>
          `radial-gradient(${l.visible ? color : "transparent"} ${l.radius}px, transparent ${l.radius}px)`,
      )
      .join(",");
    canvas.style.backgroundSize = layers
      .map((l) => `${l.size}px ${l.size}px`)
      .join(",");
    canvas.style.backgroundPosition = layers
      .map((l) => `${l.x}px ${l.y}px`)
      .join(",");
    placeControls();
    positionCardEditor();
    positionEditor();
    onView();
    const b = board.layout?.bounds();
    $(".atlasweave-recover").hidden =
      !b ||
      (b.x * board.zoom + board.pan.x < canvas.clientWidth - 70 &&
        (b.x + b.width) * board.zoom + board.pan.x > 80 &&
        b.y * board.zoom + board.pan.y < canvas.clientHeight - 60 &&
        (b.y + b.height) * board.zoom + board.pan.y > 50);
  }
  function animateView() {
    const before = transform.style.transform;
    view();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const after = transform.style.transform;
    transform.animate([{ transform: before }, { transform: after }], {
      duration: 220,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
  }
  let fitted = null;
  function fit() {
    const svg = diagram.querySelector("svg");
    if (!svg) return;
    const b = board.layout ? board.layout.bounds() : svg.viewBox.baseVal,
      w = Math.max(100, canvas.clientWidth - 220),
      h = Math.max(100, canvas.clientHeight - 140);
    board.zoom = Math.min(
      1.2,
      Math.max(0.05, Math.min(w / b.width, h / b.height)),
    );
    board.pan = {
      x:
        110 +
        (w - b.width * board.zoom) / 2 -
        (board.layout ? b.x * board.zoom : 0),
      y:
        70 +
        (h - b.height * board.zoom) / 2 -
        (board.layout ? b.y * board.zoom : 0),
    };
    fitted = { zoom: board.zoom, ...board.pan };
    animateView();
  }
  // Someone who works on the board must not have it move under their pointer.
  for (const event of ["pointerdown", "keydown"])
    on(canvas, event, () => (fitted = null), { capture: true });
  /** Nobody has used the board or its view since it was last fitted. */
  const isFitted = () =>
    !!fitted &&
    fitted.zoom === board.zoom &&
    fitted.x === board.pan.x &&
    fitted.y === board.pan.y;

  function focusIdea(id) {
    const n = board.layout?.nodes.get(id);
    if (!n) return;
    board.selection = new Set([id]);
    board.selected = id;
    board.selectedEdge = null;
    board.zoom = Math.min(
      1.6,
      Math.max(
        0.2,
        Math.min(
          (canvas.clientWidth - 180) / n.width,
          (canvas.clientHeight - 160) / n.height,
        ),
      ),
    );
    board.pan = {
      x: canvas.clientWidth / 2 - n.x * board.zoom,
      y: canvas.clientHeight / 2 - n.y * board.zoom,
    };
    animateView();
    highlight();
    $(".atlasweave-present-title").textContent = n.label;
  }
  function present(delta = 0) {
    if (!board.model?.nodes.length) return;
    finishText();
    hideMenus();
    board.presenting = true;
    root.classList.add("atlasweave-presenting");
    $(".atlasweave-presenter").hidden = false;
    const ordered = orderedPresentationNodes(board.model);
    board.presentIndex = Math.max(
      0,
      Math.min(ordered.length - 1, board.presentIndex + delta),
    );
    focusIdea(ordered[board.presentIndex].id);
    // Order is edited where it is seen: while presenting.
    const picker = $(".atlasweave-presentation-order");
    picker.replaceChildren(
      ...ordered.map((_, index) => {
        const option = picker.ownerDocument.createElement("option");
        option.value = String(index + 1);
        option.textContent = `${index + 1} of ${ordered.length}`;
        return option;
      }),
    );
    picker.value = String(board.presentIndex + 1);
    canvas.focus();
  }
  function bindPresenter() {
    on($(".atlasweave-presentation-order"), "change", (event) => {
      const position = Number(event.target.value);
      const id = orderedPresentationNodes(board.model)[board.presentIndex].id;
      board.presentIndex = position - 1;
      change((model) => setPresentationPosition(model, id, position));
      present();
    });
  }
  function exitPresent() {
    board.presenting = false;
    root.classList.remove("atlasweave-presenting");
    $(".atlasweave-presenter").hidden = true;
    fit();
    selectionControls();
  }

  function scale(
    factor,
    x = canvas.clientWidth / 2,
    y = canvas.clientHeight / 2,
    animate = false,
  ) {
    const next = Math.max(0.05, Math.min(3, board.zoom * factor));
    board.pan = {
      x: x - ((x - board.pan.x) * next) / board.zoom,
      y: y - ((y - board.pan.y) * next) / board.zoom,
    };
    board.zoom = next;
    if (animate) animateView();
    else view();
  }
  function bindWheel() {
    on(
      root,
      "wheel",
      (e) => {
        if (
          e.target.closest(
            "textarea,input,select,[contenteditable=true],.atlasweave-card-editor",
          )
        )
          return;
        e.preventDefault();
        if (board.drag) return;
        if (e.ctrlKey || e.metaKey) {
          const r = canvas.getBoundingClientRect();
          // Pinches arrive as many small deltas and wheels as few large ones.
          // Capping each event keeps both to small, even steps.
          const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
          scale(
            Math.exp(-Math.max(-10, Math.min(10, delta)) * 0.01),
            e.clientX - r.left,
            e.clientY - r.top,
          );
        } else {
          const unit = e.deltaMode === 1 ? 16 : 1;
          let dx = e.deltaX * unit,
            dy = e.deltaY * unit;
          const code = e.target.closest(".atlasweave-card-code");
          if (code) {
            const x = code.scrollLeft,
              y = code.scrollTop;
            code.scrollLeft += dx;
            code.scrollTop += dy;
            dx -= code.scrollLeft - x;
            dy -= code.scrollTop - y;
          }
          if (dx || dy) {
            board.pan.x -= dx;
            board.pan.y -= dy;
            view();
          }
        }
      },
      { passive: false },
    );
  }
  return {
    toWorld,
    toLocal,
    view,
    animateView,
    fit,
    isFitted,
    focusIdea,
    present,
    exitPresent,
    scale,
    bindWheel,
    bindPresenter,
  };
}
