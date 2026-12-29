import { cardTypes } from "../content-card.js";
import {
  membersFor,
  frameOwners,
  updateFrameMembership,
} from "../domain/board-actions.js";
import { resizeBox } from "../domain/resize-box.js";
import { alignMove } from "../alignment.js";
import { insertOnConnection, previewInsertion } from "../domain/branches.js";
import { distanceToRoute, pickNode } from "./hit-target.js";
export function createPointerInteractions({
  board,
  $,
  win,
  root,
  canvas,
  handles,
  transform,
  on,
  openLink,
  preferences,
  cardEditor,
  snapped,
  toWorld,
  finishText,
  hideMenus,
  nodeId,
  selectEdge,
  startEdgeDrag,
  showSource,
  add,
  startConnect,
  selectNode,
  hitNode,
  placePorts,
  moveEdge,
  previewConnection,
  showGhost,
  snapshotModel,
  revealEdgeHandle,
  drawGuides,
  view,
  syncSelection,
  highlight,
  placeControls,
  selectionControls,
  change,
  endEdge,
  connect,
  child,
  setTool,
  announce,
}) {
  /** Drawn routes of lines a gesture is not about, to report side effects. */
  const otherRoutes = (ids) =>
    new Map(
      board.layout.links.flatMap((link, i) =>
        ids.includes(link.edge.from) || ids.includes(link.edge.to)
          ? []
          : [[i, JSON.stringify(link.geometry?.points)]],
      ),
    );
  function reportReroutes(before) {
    let count = 0;
    for (const [i, points] of before || [])
      if (JSON.stringify(board.layout.links[i]?.geometry?.points) !== points)
        count++;
    if (count)
      announce(
        `${count === 1 ? "1 other line" : `${count} other lines`} rerouted to stay clear.`,
      );
  }

  function startResize(e) {
    const corner = e.target.closest("[data-resize]")?.dataset.resize;
    if (e.button !== 0 || !corner || !board.selected) return;
    e.preventDefault();
    finishText();
    hideMenus();
    const n = board.layout.nodes.get(board.selected);
    board.drag = {
      pointerId: e.pointerId,
      kind: "resize",
      id: board.selected,
      corner,
      start: toWorld(e.clientX, e.clientY),
      clientX: e.clientX,
      clientY: e.clientY,
      x: n.x,
      y: n.y,
      width: n.width,
      height: n.height,
      positions: board.layout.positions(),
      routes: otherRoutes([board.selected]),
      moved: false,
    };
    canvas.dataset.resizeCursor = corner;
    canvas.setPointerCapture(e.pointerId);
  }

  function bindPointerEvents() {
    bindPointerStart();
    bindPointerMovement();
    bindPointerEnd();
  }
  function bindPointerStart() {
    on(
      root,
      "pointerdown",
      (e) => {
        if (
          board.externalEditing ||
          cardEditor.active ||
          (e.button !== 0 && e.button !== 1)
        )
          return;
        if (e.button !== 1 && !board.spacePan && board.tool !== "hand") return;
        if (
          !e.target.closest(
            ".atlasweave-canvas,.atlasweave-context,.atlasweave-handles,.atlasweave-resizers,.atlasweave-edge-controls",
          )
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        finishText();
        hideMenus();
        for (const animation of transform.getAnimations()) animation.cancel();
        board.drag = {
          kind: "pan",
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          px: board.pan.x,
          py: board.pan.y,
          moved: false,
        };
        canvas.setPointerCapture(e.pointerId);
      },
      { capture: true },
    );
    on(canvas, "pointerdown", (e) => {
      if (board.externalEditing || cardEditor.active || e.button !== 0) return;
      if (e.target.closest("[data-text-link]")) return;
      finishText();
      canvas.focus({ preventScroll: true });
      hideMenus();
      const edge = e.target.closest("[data-edge]"),
        direct = nodeId(e.target.closest(".node")),
        id =
          edge || !board.layout
            ? direct
            : pickNode(
                board.layout.nodes,
                toWorld(e.clientX, e.clientY),
                board.zoom,
                direct,
              );
      if ((e.ctrlKey || e.metaKey) && openLink) {
        const item = id
          ? board.model.nodes.find((n) => n.id === id)
          : edge
            ? board.model.edges[Number(edge.dataset.edge)]
            : null;
        if (item?.link) {
          openLink(item.link);
          return;
        }
      }
      if (
        edge &&
        e.target.closest(
          ".atlasweave-wire-label,.atlasweave-edge-label-bg,.atlasweave-math-label",
        )
      ) {
        selectEdge(Number(edge.dataset.edge));
        startEdgeDrag(e, "label");
        return;
      }
      if (
        ["rect", "round", "diamond", "text", "line"].includes(board.tool) ||
        Object.hasOwn(cardTypes, board.tool)
      ) {
        if (!board.model) {
          showSource();
          return;
        }
        if (!board.layout) return;
        // The new object's editor takes focus; the press must not take it back.
        e.preventDefault();
        const point = toWorld(e.clientX, e.clientY);
        if (board.tool === "line") {
          board.drag = {
            pointerId: e.pointerId,
            kind: "line",
            start: snapped(point, e),
          };
          canvas.setPointerCapture(e.pointerId);
        } else {
          add(
            board.tool,
            point,
            board.model.nodes.find((n) => n.id === id && n.shape === "frame")
              ?.id,
          );
        }
        return;
      }
      if (id && board.layout) {
        if (board.tool === "connect") {
          startConnect(e, id);
          return;
        }
        if (e.shiftKey) {
          selectNode(id, true);
          return;
        }
        selectNode(id, false, true);
        const owners = frameOwners(board.model, board.layout.nodes);
        board.drag = {
          pointerId: e.pointerId,
          kind: "node",
          id,
          ids: [
            ...membersFor(board.model, board.selection, board.layout.nodes),
          ],
          frameMembers: owners,
          insertable: canInsert(id),
          additive: e.shiftKey,
          start: toWorld(e.clientX, e.clientY),
          clientX: e.clientX,
          clientY: e.clientY,
          moved: false,
          positions: board.layout.positions(),
          edges: board.layout.links.map((l) => structuredClone(l.edge)),
        };
        board.drag.routes = otherRoutes(board.drag.ids);
      } else if (!e.target.closest("[data-edge]")) {
        const base = e.shiftKey ? new Set(board.selection) : new Set();
        board.selection = base;
        board.selected = null;
        board.selectedEdge = null;
        selectionControls();
        board.drag = {
          pointerId: e.pointerId,
          kind: "marquee",
          x: e.clientX,
          y: e.clientY,
          base: new Set(base),
          moved: false,
        };
        canvas.setPointerCapture(e.pointerId);
      }
    });
  }
  /** A single unconnected idea can be dropped onto a connection. */
  function canInsert(id) {
    const n = board.layout.nodes.get(id);
    return (
      board.selection.size === 1 &&
      !["frame", "text", "line"].includes(n.shape) &&
      !board.model.edges.some((edge) => edge.from === id || edge.to === id)
    );
  }
  function insertionTarget(e) {
    if (!board.drag.insertable || e.altKey) return null;
    const n = board.layout.nodes.get(board.drag.id);
    let best = null,
      distance = 14 / board.zoom;
    for (const [index, link] of board.layout.links.entries()) {
      if (!link.geometry?.points || link.edge.from === link.edge.to) continue;
      const gap = distanceToRoute(link.geometry.points, n);
      if (gap <= distance) {
        best = index;
        distance = gap;
      }
    }
    return best;
  }
  function markInsertion(index) {
    if (board.drag.insertEdge === index) return;
    board.drag.insertEdge = index;
    canvas
      .querySelectorAll(".atlasweave-insert-target")
      .forEach((el) => el.classList.remove("atlasweave-insert-target"));
    if (index === null) {
      showGhost(null);
      return;
    }
    canvas
      .querySelectorAll(`[data-edge="${index}"]`)
      .forEach((el) => el.classList.add("atlasweave-insert-target"));
    const m = snapshotModel();
    showGhost(
      previewInsertion(
        m,
        index,
        m.nodes.find((n) => n.id === board.drag.id),
      ),
    );
  }
  function visiblePeers() {
    const r = canvas.getBoundingClientRect();
    const a = toWorld(r.left, r.top),
      b = toWorld(r.right, r.bottom);
    const owner = board.drag.frameMembers.get(board.drag.id);
    return [...board.layout.nodes.values()]
      .filter(
        (n) =>
          !board.drag.ids.includes(n.id) &&
          n.shape !== "frame" &&
          n.x + n.width / 2 >= a.x &&
          n.x - n.width / 2 <= b.x &&
          n.y + n.height / 2 >= a.y &&
          n.y - n.height / 2 <= b.y,
      )
      .map((n) => ({
        ...board.layout.alignmentBox(n.id),
        // Peers in the same frame are the group being arranged.
        rank: board.drag.frameMembers.get(n.id) === owner ? 0 : 1,
      }));
  }
  function updatePointer(e) {
    if (!board.drag) {
      revealEdgeHandle(e);
      if (
        !board.layout ||
        board.externalEditing ||
        board.editing ||
        e.target.closest(".atlasweave-handles")
      )
        return;
      const next =
        board.tool === "select" ? hitNode(e.clientX, e.clientY) : null;
      if (!next && board.hoveredNode) {
        const node = board.layout.nodes.get(board.hoveredNode);
        const p = toWorld(e.clientX, e.clientY);
        if (
          node &&
          Math.abs(p.x - node.x) <= node.width / 2 + 39 / board.zoom &&
          Math.abs(p.y - node.y) <= node.height / 2 + 39 / board.zoom
        )
          return;
      }
      if (next !== board.hoveredNode) {
        board.hoveredNode = next;
        placePorts();
      }
      return;
    }
    if (board.drag.kind === "edge") {
      moveEdge(e);
      return;
    }
    if (board.drag.kind === "connect") {
      if (
        Math.hypot(
          e.clientX - board.drag.start.x,
          e.clientY - board.drag.start.y,
        ) > 4
      )
        board.drag.moved = true;
      if (board.drag.moved) previewConnection(e);
      return;
    }
    if (board.drag.kind === "line") {
      drawGuides([
        {
          from: board.drag.start,
          to: snapped(toWorld(e.clientX, e.clientY), e),
        },
      ]);
      return;
    }
    if (board.drag.kind === "pan") {
      if (
        !board.drag.moved &&
        Math.hypot(e.clientX - board.drag.x, e.clientY - board.drag.y) < 3
      )
        return;
      board.drag.moved = true;
      board.pan = {
        x: board.drag.px + e.clientX - board.drag.x,
        y: board.drag.py + e.clientY - board.drag.y,
      };
      view();
      canvas.classList.add("panning");
      return;
    }
    if (board.drag.kind === "marquee") {
      if (Math.hypot(e.clientX - board.drag.x, e.clientY - board.drag.y) < 3)
        return;
      board.drag.moved = true;
      const r = canvas.getBoundingClientRect(),
        left = Math.min(board.drag.x, e.clientX),
        top = Math.min(board.drag.y, e.clientY),
        right = Math.max(board.drag.x, e.clientX),
        bottom = Math.max(board.drag.y, e.clientY);
      const box = $(".atlasweave-marquee");
      box.hidden = false;
      for (const [key, v] of Object.entries({
        left: left - r.left,
        top: top - r.top,
        width: right - left,
        height: bottom - top,
      }))
        box.style[key] = `${v}px`;
      const a = toWorld(left, top),
        b = toWorld(right, bottom);
      board.selection = new Set(board.drag.base);
      for (const n of board.layout?.nodes.values() || [])
        if (
          (n.shape !== "frame" ||
            (n.x - n.width / 2 >= a.x &&
              n.x + n.width / 2 <= b.x &&
              n.y - n.height / 2 >= a.y &&
              n.y + n.height / 2 <= b.y)) &&
          n.x + n.width / 2 >= a.x &&
          n.x - n.width / 2 <= b.x &&
          n.y + n.height / 2 >= a.y &&
          n.y - n.height / 2 <= b.y
        )
          board.selection.add(n.id);
      syncSelection();
      highlight();
      placeControls();
      return;
    }
    if (board.drag.kind === "resize") {
      if (
        !board.drag.moved &&
        Math.hypot(
          e.clientX - board.drag.clientX,
          e.clientY - board.drag.clientY,
        ) < 3
      )
        return;
      // Option mirrors the resize; Cmd or Ctrl turns snapping off.
      const free = e.metaKey || e.ctrlKey;
      const p = toWorld(e.clientX, e.clientY),
        next = resizeBox(
          board.drag,
          board.drag.corner,
          { x: p.x - board.drag.start.x, y: p.y - board.drag.start.y },
          {
            symmetric: e.altKey,
            snap: preferences.snapping && !free,
            others: free ? [] : resizePeers(),
            threshold: 6 / board.zoom,
            ...(board.layout.nodes.get(board.drag.id)?.shape === "text"
              ? { minWidth: 16, minHeight: 24 }
              : {}),
          },
        );
      if (e.shiftKey && board.drag.corner.length === 2) {
        const factor = Math.max(
          next.width / board.drag.width,
          next.height / board.drag.height,
        );
        next.width = board.drag.width * factor;
        next.height = board.drag.height * factor;
        const lean = e.altKey ? 0 : 0.5;
        next.x =
          board.drag.x +
          (next.width - board.drag.width) *
            (board.drag.corner.includes("e") ? lean : -lean);
        next.y =
          board.drag.y +
          (next.height - board.drag.height) *
            (board.drag.corner.includes("s") ? lean : -lean);
      }
      board.drag.moved = true;
      const resized = board.layout.nodes.get(board.drag.id);
      if (resized.shape === "text") resized.textWrap = true;
      const actual = board.layout.resize(board.drag.id, next);
      // Text may need more room than was asked for: keep the anchored edge.
      const anchor = e.altKey && resized.shape !== "text" ? 0 : 0.5;
      board.layout.move(board.drag.id, {
        x:
          next.x +
          (actual.width - next.width) *
            (board.drag.corner.includes("w") ? -anchor : anchor),
        y:
          next.y +
          (actual.height - next.height) *
            (board.drag.corner.includes("n") ? -anchor : anchor),
      });
      drawGuides(next.guides);
      board.layout.redraw();
      placeControls();
      return;
    }
    if (
      !board.drag.moved &&
      Math.hypot(
        e.clientX - board.drag.clientX,
        e.clientY - board.drag.clientY,
      ) < 3
    )
      return;
    board.drag.moved = true;
    // A move applied after the fact (a modifier, a frame) has no live pointer.
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("atlasweave-dragging");
    const p = toWorld(e.clientX, e.clientY),
      primary = board.drag.positions[board.drag.id],
      raw = {
        x: primary.x + p.x - board.drag.start.x,
        y: primary.y + p.y - board.drag.start.y,
      },
      target = snapped(raw, e),
      box = board.layout.alignmentBox(board.drag.id),
      moving = board.layout.nodes.get(board.drag.id),
      // Neighbours are tested against the true pointer position. The grid only
      // decides an axis no neighbour claims.
      aligned = e.altKey
        ? { x: 0, y: 0, guides: [], matched: {} }
        : alignMove(
            {
              ...box,
              x: raw.x + box.x - moving.x,
              y: raw.y + box.y - moving.y,
            },
            visiblePeers(),
            6 / board.zoom,
          ),
      dx = (aligned.matched.x ? raw.x + aligned.x : target.x) - primary.x,
      dy = (aligned.matched.y ? raw.y + aligned.y : target.y) - primary.y;
    drawGuides(aligned.guides);
    for (const id of board.drag.ids) {
      const before = board.drag.positions[id];
      board.layout.move(id, { x: before.x + dx, y: before.y + dy });
    }
    for (let i = 0; i < board.layout.links.length; i++) {
      const original = board.drag.edges[i];
      if (
        board.drag.ids.includes(original.from) &&
        board.drag.ids.includes(original.to) &&
        original.waypoints
      )
        board.layout.links[i].edge.waypoints = original.waypoints.map((p) => ({
          x: p.x + dx,
          y: p.y + dy,
        }));
    }
    board.layout.redraw();
    markInsertion(insertionTarget(e));
    placeControls();
  }
  /** Edges worth meeting while resizing: siblings, never the frame's insides. */
  function resizePeers() {
    const frame = board.layout.nodes.get(board.drag.id).shape === "frame";
    const inside = membersFor(board.model, [board.drag.id], board.layout.nodes);
    return [...board.layout.nodes.values()]
      .filter((n) => !inside.has(n.id) && (frame || n.shape !== "frame"))
      .map((n) => board.layout.alignmentBox(n.id));
  }
  let pointerFrame = 0,
    pendingPointer = null,
    lastPointer = null;
  const MODIFIERS = {
    Alt: "altKey",
    Shift: "shiftKey",
    Meta: "metaKey",
    Control: "ctrlKey",
  };
  /** Pressing or releasing a modifier applies at once, without a wiggle. */
  function modifierChanged(e) {
    const key = MODIFIERS[e.key];
    if (!key || !board.drag?.moved || !lastPointer) return;
    if (e.key === "Alt") e.preventDefault();
    queuePointer({ ...lastPointer, [key]: e.type === "keydown" });
  }
  const snapshotPointer = (e) => ({
    type: e.type,
    target: e.target,
    pointerId: e.pointerId,
    pointerType: e.pointerType,
    buttons: e.buttons,
    clientX: e.clientX,
    clientY: e.clientY,
    altKey: e.altKey,
    shiftKey: e.shiftKey,
    metaKey: e.metaKey,
    ctrlKey: e.ctrlKey,
  });
  function queuePointer(e) {
    // The button came up somewhere we could not see it. Finish where the
    // object last was instead of letting it follow the pointer.
    if (
      board.drag &&
      e.type === "pointermove" &&
      e.pointerType === "mouse" &&
      e.buttons === 0
    ) {
      endDrag(lastPointer || e, !lastPointer);
      return;
    }
    if (board.drag) lastPointer = snapshotPointer(e);
    pendingPointer = e;
    if (!pointerFrame)
      pointerFrame = win.requestAnimationFrame(() => {
        pointerFrame = 0;
        const latest = pendingPointer;
        pendingPointer = null;
        if (latest) updatePointer(latest);
      });
  }
  /** Settle a gesture before a command that changes the board. */
  function settleDrag() {
    if (board.drag)
      endDrag(
        lastPointer || {},
        !lastPointer || !["node", "resize"].includes(board.drag.kind),
      );
  }
  function bindPointerMovement() {
    on(win, "keydown", modifierChanged, { capture: true });
    on(win, "keyup", modifierChanged, { capture: true });
    on(canvas, "pointermove", queuePointer);
    on(
      win,
      "pointermove",
      (e) => {
        if (
          !board.drag ||
          (board.drag.pointerId != null && e.pointerId !== board.drag.pointerId)
        )
          return;
        e.stopPropagation();
        queuePointer(e);
      },
      { capture: true },
    );
    for (const type of ["pointerup", "pointercancel"]) {
      on(
        win,
        type,
        (e) => {
          if (
            board.drag &&
            (board.drag.pointerId == null ||
              e.pointerId === board.drag.pointerId)
          )
            endDrag(e, type === "pointercancel");
        },
        { capture: true },
      );
    }
  }
  function endDrag(e, cancel = false) {
    if (pendingPointer) {
      win.cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      const latest = pendingPointer;
      pendingPointer = null;
      if (!cancel) updatePointer(latest);
    }
    if (!cancel && board.drag?.kind === "connect" && board.drag.moved)
      previewConnection(e);
    drawGuides([]);
    const done = board.drag;
    board.drag = null;
    lastPointer = null;
    if (done?.kind === "node") {
      showGhost(null);
      canvas
        .querySelectorAll(".atlasweave-insert-target")
        .forEach((el) => el.classList.remove("atlasweave-insert-target"));
    }
    if (e.pointerId != null && canvas.hasPointerCapture(e.pointerId))
      canvas.releasePointerCapture(e.pointerId);
    delete canvas.dataset.resizeCursor;
    canvas.classList.remove("panning", "atlasweave-dragging");
    $(".atlasweave-preview").setAttribute("hidden", "");
    $(".atlasweave-marquee").hidden = true;
    highlight();
    if (!done) return;
    if (done.kind === "line") {
      if (cancel) return;
      const end = snapped(toWorld(e.clientX, e.clientY), e);
      const dx = end.x - done.start.x,
        dy = end.y - done.start.y;
      const direction =
        Math.abs(dy) < 20
          ? "horizontal"
          : Math.abs(dx) < 20
            ? "vertical"
            : dx * dy < 0
              ? "rising"
              : "falling";
      add(
        "line",
        { x: done.start.x + dx / 2, y: done.start.y + dy / 2 },
        null,
        {
          size: {
            width: Math.min(4000, Math.max(80, Math.abs(dx))),
            height: Math.min(4000, Math.max(48, Math.abs(dy))),
          },
          lineDirection: direction,
        },
      );
      return;
    }
    if (done.kind === "edge") {
      if (done.moved) {
        board.suppressClick = true;
        win.setTimeout(() => (board.suppressClick = false), 0);
      }
      endEdge(done, cancel);
      return;
    }
    if (done.kind === "marquee") {
      // Only Escape takes a finished-looking selection back. Losing the
      // pointer or the window keeps what the box already covered.
      if (cancel && (e.type === "keydown" || !done.moved))
        board.selection = done.base;
      syncSelection();
      selectionControls();
      return;
    }
    if (done.kind === "resize") {
      if (cancel) {
        board.layout.nodes.get(done.id).textWrap = board.model.nodes.find(
          (n) => n.id === done.id,
        ).textWrap;
        board.layout.resize(done.id, {
          width: done.width,
          height: done.height,
        });
        board.layout.move(done.id, { x: done.x, y: done.y });
        board.layout.redraw();
      } else if (done.moved) {
        const n = board.layout.nodes.get(done.id),
          positions = board.layout.positions();
        change((m) => {
          const node = m.nodes.find((x) => x.id === done.id);
          node.size = { width: n.width, height: n.height };
          if (node.shape === "text") node.textWrap = true;
          node.position = positions[done.id];
        });
        reportReroutes(done.routes);
      }
      placeControls();
      return;
    }
    if (done.moved) {
      board.suppressClick = true;
      win.setTimeout(() => (board.suppressClick = false), 0);
    }
    if (done.kind === "connect") {
      if (!cancel && done.moved) {
        if (done.target) {
          connect(done.from, done.target, done.fromSide, done.targetAttachment);
          board.selection = new Set([done.target]);
          board.selected = done.target;
        } else if (done.newThought) {
          child(done.fromSide || null, done.from, done.newThought, false);
          setTool("select");
        }
      } else if (!cancel && done.quickAdd) {
        child(done.fromSide, done.from);
      } else if (!cancel && board.tool === "connect") {
        if (board.keyboardConnect && board.keyboardConnect !== done.from) {
          connect(board.keyboardConnect, done.from);
          board.keyboardConnect = null;
        } else board.keyboardConnect = done.from;
      }
    } else if (done.kind === "node" && done.moved) {
      if (cancel) {
        for (const [id, p] of Object.entries(done.positions))
          board.layout.move(id, p);
        done.edges?.forEach(
          (edge, i) => (board.layout.links[i].edge = structuredClone(edge)),
        );
        board.layout.redraw();
      } else {
        if (done.insertEdge != null) {
          change((m) => {
            const node = m.nodes.find((n) => n.id === done.id);
            insertOnConnection(m, done.insertEdge, node);
          });
          return;
        }
        const positions = board.layout.positions(),
          edges = board.layout.links.map((l) => structuredClone(l.edge));
        change((m) => {
          for (const n of m.nodes)
            if (positions[n.id]) n.position = positions[n.id];
          const moving = new Set(done.ids);
          const roots = done.ids.filter(
            (id) => !moving.has(done.frameMembers.get(id)?.id),
          );
          for (const id of done.ids) {
            const owner = done.frameMembers.get(id);
            if (!owner || !moving.has(owner.id)) continue;
            const frame = m.nodes.find((n) => n.id === owner.id);
            if (!frame.members.includes(id)) frame.members.push(id);
          }
          updateFrameMembership(m, roots);
          m.edges = edges;
        });
        reportReroutes(done.routes);
      }
    }
    if (
      done.kind === "node" &&
      !done.moved &&
      !cancel &&
      !done.additive &&
      board.selection.size > 1
    ) {
      // A plain click inside a multi-selection means just this object.
      selectNode(done.id);
      return;
    }
    placeControls();
    highlight();
  }
  function bindPointerEnd() {
    on(canvas, "pointerleave", (e) => {
      if (e.relatedTarget && handles.contains(e.relatedTarget)) return;
      board.hoveredNode = null;
      if (!board.drag) {
        $(".atlasweave-preview").setAttribute("hidden", "");
        placePorts();
      }
    });
    on(canvas, "pointerup", (e) => {
      if (board.drag) endDrag(e);
    });
    on(canvas, "pointercancel", (e) => {
      if (board.drag) endDrag(e, true);
    });
    on(canvas, "lostpointercapture", (e) => {
      if (board.drag && board.drag.kind !== "pan") endDrag(e, true);
    });
  }
  function bindPointerBlur() {
    on(win, "blur", (e) => {
      board.spacePan = false;
      if (board.drag) endDrag(e, true);
    });
  }
  function cancelPointerFrame() {
    win.cancelAnimationFrame(pointerFrame);
  }
  return {
    startResize,
    bindPointerEvents,
    bindPointerBlur,
    endDrag,
    settleDrag,
    cancelPointerFrame,
  };
}
