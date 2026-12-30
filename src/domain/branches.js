/** Structural edits on connected ideas. No UI, storage or rendering. */
import {
  frameOwners,
  membersFor,
  moveNodes,
  updateFrameMembership,
  FRAME_TITLE_SPACE,
} from "./board-actions.js";

const PADDING = 40;
const boxOf = (n) => ({ ...n.position, ...n.size });
const touches = (a, b, clearance = 0) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + clearance &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + clearance;

function requireGeometry(nodes) {
  if (nodes.some((n) => !n?.position || !n.size))
    throw new Error("This action needs saved geometry");
}

/** Enlarge the frames around moved members. Frames never shrink here. */
function growOwners(model, ids, recursive = true) {
  const owners = frameOwners(model);
  let level = new Set(ids);
  while (level.size) {
    const next = new Set();
    for (const id of level) {
      const frame = owners.get(id);
      const node = model.nodes.find((n) => n.id === id);
      if (!frame?.position || !frame.size || !node?.position) continue;
      const f = boxOf(frame),
        n = boxOf(node);
      const title = node.shape === "frame" ? FRAME_TITLE_SPACE : 0;
      const left = Math.min(f.x - f.width / 2, n.x - n.width / 2 - PADDING),
        right = Math.max(f.x + f.width / 2, n.x + n.width / 2 + PADDING),
        top = Math.min(
          f.y - f.height / 2,
          n.y - n.height / 2 - PADDING - title,
        ),
        bottom = Math.max(f.y + f.height / 2, n.y + n.height / 2 + PADDING);
      if (right - left === f.width && bottom - top === f.height) continue;
      frame.position = { x: (left + right) / 2, y: (top + bottom) / 2 };
      frame.size = { width: right - left, height: bottom - top };
      next.add(frame.id);
    }
    level = recursive ? next : new Set();
  }
}

/**
 * Move one object along an axis together with whatever it would run into, then
 * do the same for every frame that has to grow around it. Nothing ends up
 * covered, and no bystander is swallowed by a growing frame.
 */
function makeRoom(model, id, { axis, sign, shift }, still) {
  const span = axis === "x" ? "width" : "height";
  const owners = frameOwners(model);
  const find = (id) => model.nodes.find((n) => n.id === id);
  const edgeOf = (n) => n.position[axis] + (sign * n.size[span]) / 2;
  const blocked = new Set(still);
  for (const id of still)
    for (let at = owners.get(id); at; at = owners.get(at.id))
      blocked.add(at.id);
  const siblings = (n) =>
    model.nodes.filter(
      (other) =>
        other.id !== n.id &&
        owners.get(other.id) === owners.get(n.id) &&
        !blocked.has(other.id) &&
        other.position &&
        other.size,
    );
  /** Push siblings beyond `edge` that `box`, once moved, would touch. */
  const push = (first, distance) => {
    const moving = new Set(first);
    for (const id of moving) {
      const node = find(id);
      const box = boxOf(node);
      box[axis] += sign * distance;
      for (const other of siblings(node))
        if (
          !moving.has(other.id) &&
          (other.position[axis] - node.position[axis]) * sign > 0 &&
          touches(box, boxOf(other), 20)
        )
          moving.add(other.id);
    }
    moveNodes(
      model,
      moving,
      axis === "x" ? sign * distance : 0,
      axis === "y" ? sign * distance : 0,
    );
    return moving;
  };
  let moved = push([id], shift);
  for (let frame = owners.get(id); frame; frame = owners.get(frame.id)) {
    const before = edgeOf(frame);
    growOwners(model, moved, false);
    const growth = (edgeOf(frame) - before) * sign;
    if (growth <= 0) return;
    const box = boxOf(frame);
    const hit = siblings(frame).filter(
      (n) => (edgeOf(n) - before) * sign > 0 && touches(box, boxOf(n), 20),
    );
    moved = new Set([
      frame.id,
      ...(hit.length
        ? push(
            hit.map((n) => n.id),
            growth,
          )
        : []),
    ]);
  }
}

/** Where an idea goes on a connection, and how far the far side must move. */
export function insertionSlot(from, to, size) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const axis =
    Math.abs(dx) - (from.width + to.width) / 2 >=
    Math.abs(dy) - (from.height + to.height) / 2
      ? "x"
      : "y";
  const across = axis === "x" ? "y" : "x",
    span = axis === "x" ? "width" : "height";
  const sign = Math.sign(to[axis] - from[axis]) || 1;
  const start = from[axis] + (sign * from[span]) / 2,
    end = to[axis] - (sign * to[span]) / 2;
  const room = (end - start) * sign;
  // Keep the rhythm the row already has, within a legible range.
  const gap = Math.max(40, Math.min(80, room));
  const shift = Math.max(0, size[span] + 2 * gap - room);
  const fits = room >= size[span] + 80;
  return {
    axis,
    sign,
    shift: fits ? 0 : shift,
    position: {
      [axis]: fits ? (start + end) / 2 : start + sign * (gap + size[span] / 2),
      [across]: (from[across] + to[across]) / 2,
    },
  };
}

/**
 * Put an idea on a connection. The original becomes source → idea and keeps its
 * label; the new half keeps the direction and style but no label, because one
 * label cannot honestly describe two connections. Manual bends described the
 * old route, so both halves route automatically.
 */
export function insertOnConnection(model, index, node) {
  const edge = model.edges[index];
  if (!edge || edge.from === edge.to)
    throw new Error("Choose a connection between two ideas");
  const from = model.nodes.find((n) => n.id === edge.from),
    to = model.nodes.find((n) => n.id === edge.to);
  const existing = model.nodes.find((n) => n.id === node.id);
  if (
    existing &&
    model.edges.some((e) => e.from === node.id || e.to === node.id)
  )
    throw new Error("Only an unconnected idea can join a connection");
  requireGeometry([from, to, { ...node, position: { x: 0, y: 0 } }]);
  const slot = insertionSlot(boxOf(from), boxOf(to), node.size);
  if (slot.shift) makeRoom(model, to.id, slot, new Set([from.id, node.id]));
  if (existing) existing.position = slot.position;
  else model.nodes.push({ ...node, position: slot.position });
  updateFrameMembership(model, [node.id]);
  growOwners(model, [node.id]);
  const half = { ...edge };
  for (const key of ["waypoints", "labelOffset", "labelAt"]) delete half[key];
  if (edge.waypoints?.length) half.routing = "auto";
  const first = { ...half, to: node.id },
    second = { ...half, from: node.id, label: "" };
  delete first.toSide;
  delete first.toRatio;
  for (const key of [
    "fromSide",
    "fromRatio",
    "link",
    "labelWidth",
    "labelFontSize",
  ])
    delete second[key];
  model.edges.splice(index, 1, first, second);
  return slot;
}

/** Boxes an insertion would create or move, without touching the model. */
export function previewInsertion(model, index, node) {
  const next = structuredClone(model);
  try {
    insertOnConnection(
      next,
      index,
      next.nodes.find((n) => n.id === node.id) || structuredClone(node),
    );
  } catch {
    return null;
  }
  const before = new Map(model.nodes.map((n) => [n.id, n.position]));
  const placed = next.nodes.find((n) => n.id === node.id);
  return [
    placed,
    ...next.nodes.filter((n) => {
      const was = before.get(n.id);
      return (
        n !== placed &&
        n.shape !== "frame" &&
        was &&
        (was.x !== n.position.x || was.y !== n.position.y)
      );
    }),
  ].map(boxOf);
}

const SIDE = (from, to) =>
  Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
    ? to.x >= from.x
      ? "right"
      : "left"
    : to.y >= from.y
      ? "bottom"
      : "top";

/** Line up everything an idea leads to, keeping sides and sibling order. */
export function tidyBranch(model, rootId, gap = { along: 80, across: 40 }) {
  const root = model.nodes.find((n) => n.id === rootId);
  requireGeometry([root]);
  const seen = new Set([rootId]);
  const inside = membersFor(model, [rootId]);
  const grow = (id) => ({
    id,
    children: model.edges
      .filter((e) => e.from === id && !seen.has(e.to) && !inside.has(e.to))
      .map((e) => e.to)
      .filter((to) => !seen.has(to) && seen.add(to)),
  });
  // Breadth first, so a shared idea belongs to its closest parent.
  const tree = grow(rootId);
  const queue = [tree];
  for (const branch of queue) {
    branch.children = branch.children.map(grow);
    queue.push(...branch.children);
  }
  if (queue.length < 2) throw new Error("This idea has no branches to tidy");
  const find = (id) => model.nodes.find((n) => n.id === id);
  requireGeometry(queue.map(({ id }) => find(id)));
  const before = new Map(queue.map(({ id }) => [id, { ...find(id).position }]));
  const place = (branch, side, start, center) => {
    const horizontal = side === "left" || side === "right";
    const axis = horizontal ? "x" : "y",
      across = horizontal ? "y" : "x",
      span = horizontal ? "width" : "height",
      acrossSpan = horizontal ? "height" : "width",
      sign = side === "right" || side === "bottom" ? 1 : -1;
    const extent = (b) =>
      Math.max(
        find(b.id).size[acrossSpan],
        b.children.reduce(
          (sum, child, i) => sum + extent(child) + (i ? gap.across : 0),
          0,
        ),
      );
    const layOut = (children, start, center) => {
      const ordered = [...children].sort(
        (p, q) => before.get(p.id)[across] - before.get(q.id)[across],
      );
      let at =
        center -
        ordered.reduce(
          (sum, child, i) => sum + extent(child) + (i ? gap.across : 0),
          0,
        ) /
          2;
      for (const child of ordered) {
        const node = find(child.id),
          size = extent(child);
        const target = {
          [axis]: start + sign * (gap.along + node.size[span] / 2),
          [across]: at + size / 2,
        };
        moveNodes(
          model,
          [child.id],
          target.x - node.position.x,
          target.y - node.position.y,
        );
        layOut(
          child.children,
          target[axis] + (sign * node.size[span]) / 2,
          target[across],
        );
        at += size + gap.across;
      }
    };
    layOut(branch, start, center);
  };
  for (const side of ["right", "left", "bottom", "top"]) {
    const children = tree.children.filter(
      ({ id }) => SIDE(root.position, before.get(id)) === side,
    );
    if (!children.length) continue;
    const horizontal = side === "left" || side === "right";
    const sign = side === "right" || side === "bottom" ? 1 : -1;
    place(
      children,
      side,
      horizontal
        ? root.position.x + (sign * root.size.width) / 2
        : root.position.y + (sign * root.size.height) / 2,
      horizontal ? root.position.y : root.position.x,
    );
  }
  // A manual bend is only stale when its two ends moved differently.
  for (const e of model.edges) {
    if (!e.waypoints || !before.has(e.from) || !before.has(e.to)) continue;
    const delta = (id) => ({
      x: find(id).position.x - before.get(id).x,
      y: find(id).position.y - before.get(id).y,
    });
    const p = delta(e.from),
      q = delta(e.to);
    if (Math.hypot(p.x - q.x, p.y - q.y) > 0.5) {
      delete e.waypoints;
      e.routing = "auto";
    }
  }
  growOwners(
    model,
    queue.map(({ id }) => id),
  );
}

/** Paragraphs that could stand alone. Formulas and code stay in one piece. */
export function separateThoughts(node) {
  if (
    !node ||
    node.card ||
    ["frame", "line"].includes(node.shape) ||
    /\$\$|```|~~~/.test(node.label)
  )
    return [];
  const thoughts = node.label
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return thoughts.length > 1 ? thoughts : [];
}

/** Optional: one card per paragraph, stacked under the original. */
export function splitThoughts(model, id, nextId, measure = (n) => n.size) {
  const node = model.nodes.find((n) => n.id === id);
  const thoughts = separateThoughts(node);
  if (!thoughts.length) throw new Error("This idea has one thought");
  requireGeometry([node]);
  const { textAlignments, presentationOrder, link, ...style } = node;
  void textAlignments;
  void presentationOrder;
  void link;
  const top = node.position.y - node.size.height / 2;
  node.label = thoughts[0];
  delete node.textAlignments;
  node.size = { ...measure(node) };
  node.position = { x: node.position.x, y: top + node.size.height / 2 };
  let bottom = top + node.size.height;
  const made = [];
  for (const label of thoughts.slice(1)) {
    const next = { ...style, id: nextId(model), label };
    next.size = { ...measure(next) };
    next.position = {
      x: node.position.x,
      y: bottom + 20 + next.size.height / 2,
    };
    bottom = next.position.y + next.size.height / 2;
    model.nodes.push(next);
    made.push(next.id);
  }
  const owner = frameOwners(model).get(id);
  if (owner)
    owner.members.push(...made.filter((m) => !owner.members.includes(m)));
  growOwners(model, made);
  return [id, ...made];
}

/** Change what a shape is without changing which thought it is. */
export function convertShape(model, id, shape, size) {
  const node = model.nodes.find((n) => n.id === id);
  if (!node || node.card || ["frame", "line"].includes(node.shape))
    throw new Error("This object cannot change shape");
  if (!["rect", "round", "diamond", "text"].includes(shape))
    throw new Error("Unknown shape");
  if (shape === "text" && model.edges.some((e) => e.from === id || e.to === id))
    throw new Error("Remove its connections before making this a label");
  node.shape = shape;
  if (shape === "text") node.textWrap = false;
  else delete node.textWrap;
  if (size) node.size = { ...size };
}
