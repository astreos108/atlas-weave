import { placeConnectedThought, siblingGap } from "../thought-placement.js";
import { frameOwners, updateFrameMembership } from "../domain/board-actions.js";
import { convertShape } from "../domain/branches.js";
import { connectionTarget } from "./hit-target.js";
import { nearestAlong, pointAlong } from "../connector-labels.js";
import { connectorPath, insetEndpoints } from "../connector-projection.js";
import {
  magneticAttachment,
  connectorAlignment,
  attachmentGuides,
} from "../connector-guides.js";
import { dragSegment, dragBend } from "../connector-routing.js";
import { nextId } from "../model.js";
/** Screen pixels around a card in which a new line is not yet a new card. */
const CHANGED_MIND = 40;
const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" };
export function createConnectorInteractions({
  board,
  $,
  doc,
  canvas,
  handles,
  context,
  on,
  preferences,
  getDefaultBoxColor,
  snapped,
  finishText,
  hideMenus,
  selectNode,
  change,
  setTool,
  toLocal,
  toWorld,
  highlight,
  placeControls,
  selectionControls,
}) {
  function thoughtPosition(from, side, drop, event) {
    const nodes = board.layout.nodes;
    const parent = nodes.get(from);
    const owner = frameOwners(board.model, nodes).get(from);
    const frame = owner && nodes.get(owner.id);
    const stays =
      frame &&
      (!drop ||
        (Math.abs(drop.x - frame.x) <= frame.width / 2 &&
          Math.abs(drop.y - frame.y) <= frame.height / 2));
    const neighbours = board.model.edges.flatMap((e) =>
      e.from === from
        ? [nodes.get(e.to)]
        : e.to === from
          ? [nodes.get(e.from)]
          : [],
    );
    return placeConnectedThought(
      parent,
      nodes.values(),
      side,
      preferences.snapping && !event?.altKey,
      drop,
      {
        frame: stays ? frame : null,
        gap: siblingGap(parent, neighbours, side),
      },
    );
  }
  /** Outline where things will land: the new one first, then any it moves. */
  function showGhost(boxes) {
    const [box, ...shifted] = [boxes].flat().filter(Boolean);
    const preview = $(".atlasweave-preview"),
      rect = $(".atlasweave-thought-ghost");
    preview.toggleAttribute("hidden", !box);
    rect.toggleAttribute("hidden", !box);
    $(".atlasweave-preview-line").setAttribute("d", "");
    preview
      .querySelectorAll(".atlasweave-shift-ghost")
      .forEach((el) => el.remove());
    if (box) placeGhost(box);
    for (const other of shifted) {
      const el = rect.cloneNode();
      el.classList.replace(
        "atlasweave-thought-ghost",
        "atlasweave-shift-ghost",
      );
      preview.append(el);
      placeGhost(other, el);
    }
  }
  function placeGhost(box, el = $(".atlasweave-thought-ghost")) {
    const p = toLocal({
      x: box.x - box.width / 2,
      y: box.y - box.height / 2,
    });
    for (const [key, value] of Object.entries({
      x: p.x,
      y: p.y,
      width: box.width * board.zoom,
      height: box.height * board.zoom,
    }))
      el.setAttribute(key, value);
  }
  function child(side = "right", from = board.selected, box, edit = true) {
    if (
      !from ||
      !board.model ||
      !board.layout?.nodes.has(from) ||
      board.layout.nodes.get(from).shape === "text"
    )
      return;
    finishText();
    const { x, y, width, height } = box || thoughtPosition(from, side);
    const id = nextId(board.model);
    change(
      (m) => {
        m.nodes.push({
          id,
          label: "A new thought",
          shape: "rect",
          ...getDefaultBoxColor(),
          size: { width, height },
          position: { x, y },
        });
        m.edges.push({
          from,
          to: id,
          label: "",
          routing: "auto",
          ...(side
            ? {
                fromSide: side,
                ...(!box
                  ? {
                      toSide: opposite[side],
                    }
                  : {}),
              }
            : {}),
          toRatio: 0,
        });
        updateFrameMembership(m, [id]);
        board.selection = new Set([id]);
        board.selected = id;
        board.selectedEdge = null;
        board.hoveredNode = null;
      },
      { editAfter: edit ? id : null, fresh: true },
    );
  }
  function bindQuickAdd() {
    on(handles, "click", (e) => {
      const button = e.target.closest("[data-port],[data-quick-add]");
      const side = button?.dataset.quickAdd;
      if (side && e.detail === 0 && !board.suppressClick) {
        $(".atlasweave-preview").setAttribute("hidden", "");
        child(side, button.dataset.owner);
      }
    });
    on(handles, "pointerover", (e) => {
      const button = e.target.closest("[data-port],[data-quick-add]");
      const from = button?.dataset.owner;
      if (
        !button?.dataset.quickAdd ||
        !from ||
        board.drag ||
        board.externalEditing
      )
        return;
      const side = button.dataset.port || button.dataset.quickAdd;
      showConnectionPreview(
        from,
        side,
        thoughtPosition(from, side),
        null,
        true,
      );
    });
    on(handles, "pointerout", (e) => {
      if (
        !board.drag &&
        !e.relatedTarget?.closest?.("[data-port],[data-quick-add]")
      )
        $(".atlasweave-preview").setAttribute("hidden", "");
    });
  }
  function connect(from, to, fromSide, targetAttachment) {
    if (from === to) return;
    // Floating labels become shapes in place when something connects to them.
    const labels = [from, to]
      .filter((id) => board.layout.nodes.get(id)?.shape === "text")
      .map((id) => [id, board.layout.fitText(id, { shape: "rect" })]);
    change((m) => {
      for (const [id, size] of labels) convertShape(m, id, "rect", size);
      if (!m.edges.some((e) => e.from === from && e.to === to))
        m.edges.push({
          from,
          to,
          label: "",
          routing: "auto",
          ...(fromSide ? { fromSide } : {}),
          ...(targetAttachment
            ? {
                ...(targetAttachment.center
                  ? {}
                  : { toSide: targetAttachment.side }),
                toRatio: targetAttachment.ratio,
              }
            : {}),
        });
    });
    setTool("select");
  }
  function hitNode(x, y, exclude) {
    const p = toWorld(x, y);
    for (const n of [...board.layout.nodes.values()].reverse()) {
      if (n.id === exclude || n.shape === "text") continue;
      // Frames accept a connection at their border, leaving their interior
      // available for child shapes and deliberate new thoughts.
      if (n.shape === "frame") {
        const dx = Math.abs(p.x - n.x),
          dy = Math.abs(p.y - n.y);
        const tolerance = 12 / board.zoom;
        if (dx > n.width / 2 + tolerance || dy > n.height / 2 + tolerance)
          continue;
        if (
          Math.min(Math.abs(dx - n.width / 2), Math.abs(dy - n.height / 2)) >
          tolerance
        )
          continue;
      }
      const dx = Math.abs(p.x - n.x) / (n.width / 2 + 8 / board.zoom),
        dy = Math.abs(p.y - n.y) / (n.height / 2 + 8 / board.zoom);
      if (n.shape === "diamond" ? dx + dy <= 1.12 : dx <= 1 && dy <= 1)
        return n.id;
    }
    return null;
  }
  function startConnect(e, from, fromSide, quickAdd = false) {
    if (board.layout.nodes.get(from)?.shape === "line") return;
    finishText();
    hideMenus();
    selectNode(from);
    board.drag = {
      kind: "connect",
      pointerId: e.pointerId,
      from,
      fromSide,
      quickAdd,
      start: { x: e.clientX, y: e.clientY },
      moved: false,
      target: null,
    };
    canvas.setPointerCapture(e.pointerId);
    context.hidden = true;
    handles.hidden = true;
  }
  function bindConnectorHandles() {
    on(handles, "pointerdown", (e) => {
      if (e.button !== 0) return;
      const port = e.target.closest("[data-port],[data-quick-add]");
      const from = port?.dataset.owner;
      if (port && from && !board.externalEditing) {
        e.preventDefault();
        e.stopPropagation();
        startConnect(
          e,
          from,
          port.dataset.port || port.dataset.quickAdd,
          !!port.dataset.quickAdd,
        );
      }
    });
    bindEdgeHandles();
  }
  function showConnectionPreview(from, side, target, hit, ghost) {
    // Planned with every other line on the board, exactly as the committed
    // connection will be, so releasing the pointer changes nothing.
    const known = target.id && board.layout.nodes.has(target.id);
    const toSide =
      ghost && !board.drag ? opposite[side] : hit?.center ? null : hit?.side;
    const points = board.layout.previewRoute(
      {
        from,
        to: known ? target.id : "preview",
        label: "",
        routing: "auto",
        ...(side ? { fromSide: side } : {}),
        ...(toSide ? { toSide } : {}),
        toRatio: hit?.ratio ?? 0,
      },
      known ? null : target,
    );
    const preview = $(".atlasweave-preview");
    preview.removeAttribute("hidden");
    $(".atlasweave-preview-line").setAttribute(
      "d",
      connectorPath(insetEndpoints(points).map(toLocal), [], 9 * board.zoom),
    );
    const rect = $(".atlasweave-thought-ghost");
    rect.toggleAttribute("hidden", !ghost);
    if (ghost) placeGhost(target);
  }
  /** An existing idea near the pointer always wins over making a new one. */
  function dropTarget(p, from) {
    const skip = new Set();
    const owners = frameOwners(board.model, board.layout.nodes);
    for (
      let at = owners.get(from);
      at && !skip.has(at.id);
      at = owners.get(at.id)
    )
      skip.add(at.id);
    return connectionTarget(board.layout.nodes, p, board.zoom, {
      exclude: from,
      skip,
    });
  }
  function previewConnection(e) {
    const at = toWorld(e.clientX, e.clientY);
    const source = board.layout.nodes.get(board.drag.from);
    const within = (margin) =>
      source.shape !== "frame" &&
      Math.abs(at.x - source.x) <= source.width / 2 + margin / board.zoom &&
      Math.abs(at.y - source.y) <= source.height / 2 + margin / board.zoom;
    const found = within(8) ? null : dropTarget(at, board.drag.from);
    // Letting go right beside the card a line came from takes the line back.
    // The plus button asks for a new card, so there any drag away counts.
    const home =
      within(8) || (!found && !board.drag.quickAdd && within(CHANGED_MIND));
    const pointed = home ? board.drag.from : found;
    board.drag.target = home ? null : pointed;
    if (home) {
      board.drag.newThought = null;
      $(".atlasweave-preview").setAttribute("hidden", "");
      drawGuides([]);
      highlight();
      return;
    }
    const a = board.layout.nodes.get(board.drag.from);
    const p = toWorld(e.clientX, e.clientY);
    const bounds = canvas.getBoundingClientRect();
    board.drag.newThought =
      !pointed &&
      e.clientX > bounds.left + 85 &&
      e.clientX < bounds.right - 10 &&
      e.clientY > bounds.top + 10 &&
      e.clientY < bounds.bottom - 60
        ? thoughtPosition(board.drag.from, board.drag.fromSide, p, e)
        : null;
    const target = board.drag.target
      ? board.layout.nodes.get(board.drag.target)
      : board.drag.newThought || { ...p, width: 0, height: 0, shape: "rect" };
    const hit = board.drag.target
      ? magneticAttachment(target, p, board.zoom, !e.altKey, a)
      : null;
    board.drag.targetAttachment = hit;
    drawGuides(hit ? attachmentGuides(target, hit) : []);
    showConnectionPreview(
      board.drag.from,
      board.drag.fromSide,
      target,
      hit,
      !!board.drag.newThought,
    );
    highlight();
  }
  function startEdgeDrag(e, kind, index = 0) {
    if (e.button !== 0 || board.selectedEdge === null || !board.layout) return;
    e.preventDefault();
    finishText();
    hideMenus();
    const link = board.layout.links[board.selectedEdge];
    board.drag = {
      kind: "edge",
      pointerId: e.pointerId,
      action: kind,
      index,
      edgeIndex: board.selectedEdge,
      original: structuredClone(link.edge),
      points: link.geometry.points.map((p) => ({ ...p })),
      // Where the label is drawn now, even if it was placed automatically.
      label: { x: link.geometry.label.x, y: link.geometry.label.y },
      start: toWorld(e.clientX, e.clientY),
      clientX: e.clientX,
      clientY: e.clientY,
      moved: false,
      target: null,
    };
    canvas.setPointerCapture(e.pointerId);
  }
  function bindEdgeHandles() {
    on($(".atlasweave-edge-controls"), "pointerdown", (e) => {
      const b = e.target.closest("[data-edge-control]");
      if (b)
        startEdgeDrag(e, b.dataset.edgeControl, Number(b.dataset.index) || 0);
    });
  }
  function connectorAnchors(exclude) {
    return [...board.layout.nodes.values()]
      .filter((n) => n.shape !== "frame")
      .flatMap((n) => [
        { x: n.x, y: n.y },
        { x: n.x - n.width / 2, y: n.y },
        { x: n.x + n.width / 2, y: n.y },
        { x: n.x, y: n.y - n.height / 2 },
        { x: n.x, y: n.y + n.height / 2 },
      ])
      .concat(
        board.layout.links.flatMap((l, i) =>
          i === exclude ? [] : l.geometry?.points || [],
        ),
      );
  }
  function moveEdge(e) {
    const d = board.drag,
      link = board.layout.links[d.edgeIndex],
      p =
        d.action === "label" || d.action === "label-width"
          ? toWorld(e.clientX, e.clientY)
          : snapped(toWorld(e.clientX, e.clientY), e);
    if (
      !d.moved &&
      Math.hypot(e.clientX - d.clientX, e.clientY - d.clientY) < 3
    )
      return;
    d.moved = true;
    link.edge = structuredClone(d.original);
    if (d.action === "from" || d.action === "to") {
      const other = d.action === "from" ? d.original.to : d.original.from;
      d.target = dropTarget(toWorld(e.clientX, e.clientY), other);
      const n = d.target
          ? board.layout.nodes.get(d.target)
          : { ...p, width: 0, height: 0, shape: "rect" },
        attachment = magneticAttachment(
          n,
          toWorld(e.clientX, e.clientY),
          board.zoom,
          !e.altKey,
          board.layout.nodes.get(other),
        ),
        prefix = d.action === "from" ? "from" : "to";
      drawGuides(d.target ? attachmentGuides(n, attachment) : []);
      if (attachment.center && !link.edge.waypoints?.length)
        delete link.edge[`${prefix}Side`];
      else link.edge[`${prefix}Side`] = attachment.side;
      link.edge[`${prefix}Ratio`] = attachment.ratio;
      // Over a card the line is already connected to it; otherwise its end
      // follows the pointer.
      delete link.previewFrom;
      delete link.previewTo;
      if (d.target) link.edge[prefix] = d.target;
      else link[prefix === "from" ? "previewFrom" : "previewTo"] = n;
    } else if (d.action === "label") {
      // Labels go exactly where they are put: no grid and no magnets.
      // They stay tied to the closest part of the line, so a later reroute
      // takes the label along instead of leaving it behind.
      const at = {
        x: d.label.x + p.x - d.start.x,
        y: d.label.y + p.y - d.start.y,
      };
      const anchor = nearestAlong(link.geometry.points, at);
      link.edge.labelAt = Math.round(anchor.at * 10000) / 10000;
      const base = pointAlong(link.geometry.points, link.edge.labelAt);
      link.edge.labelOffset = {
        x: Math.round((at.x - base.x) * 100) / 100,
        y: Math.round((at.y - base.y) * 100) / 100,
      };
    } else if (d.action === "label-width") {
      link.edge.labelWidth = Math.max(
        60,
        Math.min(800, (d.original.labelWidth || 180) + 2 * (p.x - d.start.x)),
      );
    } else {
      const aligned = connectorAlignment(
        toWorld(e.clientX, e.clientY),
        connectorAnchors(d.edgeIndex),
        board.zoom,
        !e.altKey,
      );
      for (const axis of ["x", "y"])
        if (aligned.guides.some((g) => g.axis === axis))
          p[axis] = aligned.point[axis];
      drawGuides(aligned.guides);
      const points =
        d.action === "bend"
          ? dragBend(d.points, d.index, p)
          : dragSegment(d.points, d.index, p);
      link.edge.routing = "orthogonal";
      link.edge.waypoints = points.slice(1, -1);
    }
    board.layout.redraw();
    highlight();
    placeControls();
  }
  function endEdge(d, cancel) {
    const link = board.layout.links[d.edgeIndex];
    const next = structuredClone(link.edge);
    delete link.previewFrom;
    delete link.previewTo;
    link.edge = structuredClone(d.original);
    let label = null;
    if (!cancel && d.moved) {
      if (d.action === "from" || d.action === "to") {
        if (d.target) {
          next[d.action] = d.target;
          if (board.layout.nodes.get(d.target).shape === "text")
            label = [
              d.target,
              board.layout.fitText(d.target, { shape: "rect" }),
            ];
        } else {
          board.layout.redraw();
          selectionControls();
          return;
        }
      }
      change((m) => {
        if (label) convertShape(m, label[0], "rect", label[1]);
        m.edges[d.edgeIndex] = next;
      });
    } else if (d.moved) board.layout.redraw();
    else {
      // A plain press. Redrawing here would replace the pressed text and the
      // browser would never report the double-click that edits it.
      placeControls();
      return;
    }
    selectionControls();
  }

  function drawGuides(guides) {
    const svg = $(".atlasweave-guides");
    svg.replaceChildren();
    for (const g of guides) {
      const a = toLocal(
          g.from ??
            (g.axis === "x"
              ? { x: g.value, y: g.start }
              : { x: g.start, y: g.value }),
        ),
        b = toLocal(
          g.to ??
            (g.axis === "x"
              ? { x: g.value, y: g.end }
              : { x: g.end, y: g.value }),
        ),
        line = doc.createElementNS("http://www.w3.org/2000/svg", "line");
      for (const [k, v] of Object.entries({
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
      }))
        line.setAttribute(k, v);
      if (g.port) {
        // Where the line will attach if released now, before anything snaps.
        const dot = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
        dot.setAttribute("cx", a.x);
        dot.setAttribute("cy", a.y);
        dot.setAttribute("r", 4);
        dot.classList.add("atlasweave-connector-port");
        svg.append(dot);
        continue;
      }
      if (g.kind) line.classList.add("atlasweave-connector-guide");
      if (g.kind === "distance")
        line.classList.add("atlasweave-distance-guide");
      svg.append(line);
      if (g.label) {
        const text = doc.createElementNS("http://www.w3.org/2000/svg", "text"),
          flat = g.axis === "y";
        text.textContent = g.label;
        text.classList.add("atlasweave-guide-distance");
        text.setAttribute("x", (a.x + b.x) / 2 + (flat ? 0 : 6));
        text.setAttribute("y", (a.y + b.y) / 2 + (flat ? -6 : 4));
        text.setAttribute("text-anchor", flat ? "middle" : "start");
        svg.append(text);
      }
      if (g.point) {
        const at = toLocal(g.point),
          dot = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
        dot.setAttribute("cx", at.x);
        dot.setAttribute("cy", at.y);
        dot.setAttribute("r", 4);
        dot.classList.add(
          "atlasweave-connector-port",
          "atlasweave-connector-snap",
        );
        svg.append(dot);
      }
    }
  }

  return {
    child,
    connect,
    hitNode,
    startConnect,
    previewConnection,
    showGhost,
    startEdgeDrag,
    moveEdge,
    endEdge,
    drawGuides,
    bindQuickAdd,
    bindConnectorHandles,
  };
}
