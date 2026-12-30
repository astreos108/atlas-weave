const SVG = "http://www.w3.org/2000/svg";
/** Room between the board's content and the edge of the map. */
const INSET = 8;
/** Smaller views have no space to give up to a map. */
const MIN_VIEW = { width: 520, height: 340 };

/** Whether the board is larger than what the view can show at this zoom. */
export function needsMinimap(bounds, zoom, view) {
  return (
    view.width >= MIN_VIEW.width &&
    view.height >= MIN_VIEW.height &&
    (bounds.width * zoom > view.width || bounds.height * zoom > view.height)
  );
}
/** Scale and offset that center `bounds` in a map of `size`. */
export function mapProjection(bounds, size) {
  const scale = Math.min(
    (size.width - 2 * INSET) / bounds.width,
    (size.height - 2 * INSET) / bounds.height,
  );
  return {
    scale,
    x: (size.width - bounds.width * scale) / 2 - bounds.x * scale,
    y: (size.height - bounds.height * scale) / 2 - bounds.y * scale,
  };
}
/** The visible part of the board on the map, cut off at the map's edge. */
export function viewOnMap(map, { zoom, pan, view, size }) {
  const span = (offset, start, length, limit) => {
    const clamp = (value) => Math.max(1, Math.min(limit - 1, value)),
      from = clamp(offset + (-start / zoom) * map.scale),
      to = clamp(offset + ((length - start) / zoom) * map.scale);
    return [from, to - from];
  };
  const [x, width] = span(map.x, pan.x, view.width, size.width),
    [y, height] = span(map.y, pan.y, view.height, size.height);
  return { x, y, width, height };
}

/**
 * A small map above the zoom controls while the board does not fit the view.
 * It is drawn from the layout and never stored. A button folds it away.
 */
export function createMinimap({
  board,
  $,
  root,
  canvas,
  on,
  setPan,
  expanded,
  refresh,
  save,
}) {
  const doc = root.ownerDocument,
    host = $(".atlasweave-minimap"),
    fold = $("[data-action=minimap]"),
    element = (tag, className) => {
      const el = doc.createElementNS(SVG, tag);
      el.setAttribute("class", className);
      return el;
    };
  const svg = element("svg", "atlasweave-minimap-map"),
    shapes = element("g", "atlasweave-minimap-shapes"),
    veil = element("path", "atlasweave-minimap-veil"),
    frame = element("rect", "atlasweave-minimap-view");
  veil.setAttribute("fill-rule", "evenodd");
  frame.setAttribute("rx", "3");
  svg.append(shapes, veil, frame);
  host.append(svg);
  let map = null,
    drawn = "",
    grab = null;

  const viewSize = () => ({
    width: canvas.clientWidth,
    height: canvas.clientHeight,
  });
  const set = (el, attributes) => {
    for (const [key, value] of Object.entries(attributes))
      el.setAttribute(key, value);
  };
  function drawShape(n) {
    const width = Math.max(2, n.width * map.scale),
      height = Math.max(2, n.height * map.scale),
      x = map.x + n.x * map.scale,
      y = map.y + n.y * map.scale;
    if (n.lineEl) {
      const line = element("line", "atlasweave-minimap-line"),
        end = (key) => Number(n.lineEl.getAttribute(key)) * map.scale;
      set(line, {
        x1: x + end("x1"),
        x2: x + end("x2"),
        y1: y + end("y1"),
        y2: y + end("y2"),
      });
      line.style.stroke = n.stroke;
      return line;
    }
    const el = element(
      n.shape === "diamond" ? "polygon" : "rect",
      `atlasweave-minimap-${["frame", "text"].includes(n.shape) ? n.shape : "card"}`,
    );
    if (n.shape === "diamond")
      el.setAttribute(
        "points",
        `${x},${y - height / 2} ${x + width / 2},${y} ${x},${y + height / 2} ${x - width / 2},${y}`,
      );
    else
      set(el, {
        x: x - width / 2,
        y: y - height / 2,
        width,
        height,
        rx: n.shape === "round" ? height / 2 : 1.5,
      });
    el.style.setProperty("--map-fill", n.fill);
    el.style.setProperty("--map-stroke", n.stroke);
    el.classList.toggle(
      "atlasweave-minimap-selected",
      board.selection.has(n.id),
    );
    return el;
  }
  function drawShapes(size) {
    const nodes = [...board.layout.nodes.values()];
    // Panning redraws nothing but the frame.
    const next = JSON.stringify([
      size,
      map,
      nodes.map((n) => [
        n.x,
        n.y,
        n.width,
        n.height,
        n.shape,
        n.lineDirection,
        n.fill,
        n.stroke,
        board.selection.has(n.id),
      ]),
    ]);
    if (next === drawn) return;
    drawn = next;
    // Frames go underneath, outer ones first, as on the board.
    const depth = (n) => (n.shape === "frame" ? -n.width * n.height : 1);
    shapes.replaceChildren(
      ...nodes.sort((a, b) => depth(a) - depth(b)).map(drawShape),
    );
  }
  function update() {
    const view = viewSize(),
      bounds = board.layout?.nodes.size ? board.layout.bounds() : null;
    // A card on the move must not make the map come and go under it.
    const useful =
        !!bounds &&
        !board.presenting &&
        (board.drag ? !fold.hidden : needsMinimap(bounds, board.zoom, view)),
      open = useful && expanded;
    fold.hidden = !useful;
    host.hidden = !open;
    root.classList.toggle("atlasweave-mapped", open);
    if (!open) {
      grab = null;
      return;
    }
    const size = { width: svg.clientWidth, height: svg.clientHeight };
    if (!size.width || !size.height) return;
    map = mapProjection(bounds, size);
    svg.setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
    drawShapes(size);
    const shown = viewOnMap(map, {
      zoom: board.zoom,
      pan: board.pan,
      view,
      size,
    });
    set(frame, shown);
    const { x, y, width, height } = shown;
    veil.setAttribute(
      "d",
      `M0 0H${size.width}V${size.height}H0ZM${x} ${y}h${width}v${height}h${-width}Z`,
    );
  }
  function label() {
    const text = expanded ? "Hide minimap" : "Show minimap";
    fold.title = text;
    fold.setAttribute("aria-label", text);
    fold.setAttribute("aria-expanded", String(expanded));
  }
  label();
  function setExpanded(value) {
    expanded = value;
    label();
    refresh();
  }
  function toggle() {
    setExpanded(!expanded);
    save(expanded);
  }
  const boardPoint = (e) => {
    const box = svg.getBoundingClientRect();
    return {
      x: (e.clientX - box.left - map.x) / map.scale,
      y: (e.clientY - box.top - map.y) / map.scale,
    };
  };
  function look(center) {
    const view = viewSize();
    setPan({
      x: view.width / 2 - center.x * board.zoom,
      y: view.height / 2 - center.y * board.zoom,
    });
  }
  on(host, "pointerdown", (e) => {
    if (e.button !== 0 || board.drag || !map) return;
    e.preventDefault();
    const at = boardPoint(e),
      view = viewSize(),
      center = {
        x: (view.width / 2 - board.pan.x) / board.zoom,
        y: (view.height / 2 - board.pan.y) / board.zoom,
      },
      held =
        Math.abs(at.x - center.x) <= view.width / 2 / board.zoom &&
        Math.abs(at.y - center.y) <= view.height / 2 / board.zoom;
    // The frame moves from where it is held; elsewhere the view goes there.
    grab = {
      pointerId: e.pointerId,
      x: held ? center.x - at.x : 0,
      y: held ? center.y - at.y : 0,
    };
    host.setPointerCapture(e.pointerId);
    if (!held) look(at);
  });
  on(host, "pointermove", (e) => {
    if (grab?.pointerId !== e.pointerId) return;
    const at = boardPoint(e);
    look({ x: at.x + grab.x, y: at.y + grab.y });
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    on(host, type, () => {
      grab = null;
    });
  // Keep the keyboard on the board after using the map.
  on(host, "mousedown", (e) => e.preventDefault());
  return { update, setExpanded, toggle };
}
