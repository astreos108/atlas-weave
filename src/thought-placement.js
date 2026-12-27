import { GRID, SIDES, snapPoint } from "./connector-routing.js";

const CLEARANCE = 40;
const overlaps = (a, b) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + CLEARANCE &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + CLEARANCE;

const DEFAULT_GAP = 80;
const FRAME_INSET = 20;

/**
 * Where a new idea connected to `parent` goes. Inside a frame the idea stays in
 * the frame while there is room, and it repeats the gap its siblings use.
 */
export function placeConnectedThought(
  parent,
  nodes,
  side,
  snap,
  drop,
  { frame = null, gap = DEFAULT_GAP } = {},
) {
  const size =
    parent.shape === "frame"
      ? { width: 160, height: 80 }
      : { width: parent.width, height: parent.height };
  const direction = SIDES[side] || SIDES.right;
  const axis = direction.x ? "x" : "y";
  const across = axis === "x" ? "y" : "x";
  const span = axis === "x" ? size.width : size.height;
  const parentSpan = axis === "x" ? parent.width : parent.height;
  const acrossSpan = axis === "x" ? size.height : size.width;
  const occupied = [...nodes].filter((node) => node.shape !== "frame");
  const boxAt = (point) => ({ ...size, ...snapPoint(point, snap) });
  const clear = (box) => !occupied.some((node) => overlaps(box, node));
  const reach = (parentSpan + span) / 2 + gap;
  const inside = (box) =>
    !frame ||
    (Math.abs(box.x - frame.x) <= (frame.width - box.width) / 2 - FRAME_INSET &&
      Math.abs(box.y - frame.y) <=
        (frame.height - box.height) / 2 - FRAME_INSET);
  const within = (value, center, room) => {
    if (room < 0) return value;
    const step = snap ? GRID : 1;
    return Math.max(
      Math.ceil((center - room) / step) * step,
      Math.min(Math.floor((center + room) / step) * step, value),
    );
  };
  const origin = drop
    ? frame
      ? {
          x: within(
            drop.x,
            frame.x,
            (frame.width - size.width) / 2 - FRAME_INSET,
          ),
          y: within(
            drop.y,
            frame.y,
            (frame.height - size.height) / 2 - FRAME_INSET,
          ),
        }
      : { x: drop.x, y: drop.y }
    : {
        x: parent.x + direction.x * reach,
        y: parent.y + direction.y * reach,
      };
  const first = boxAt(origin);
  if (clear(first) && inside(first)) return first;

  // Search both neighboring slots in the same row before extending the branch.
  const step = Math.ceil((acrossSpan + CLEARANCE) / GRID) * GRID;
  const slots = [];
  for (let offset = 1; offset <= 3; offset++)
    for (const sign of [-1, 1])
      slots.push(
        boxAt({
          ...origin,
          [across]: origin[across] + offset * sign * step,
        }),
      );
  const slot =
    slots.find((box) => clear(box) && inside(box)) ||
    (clear(first) ? first : slots.find(clear));
  if (slot) return slot;

  const sign = direction[axis];
  let box = first;
  for (let i = 0; i <= occupied.length; i++) {
    const blockers = occupied.filter((node) => overlaps(box, node));
    if (!blockers.length) return box;
    const boundary = Math.max(
      ...blockers.map(
        (node) =>
          sign * node[axis] +
          (span + (axis === "x" ? node.width : node.height)) / 2,
      ),
    );
    box = boxAt({
      ...box,
      [axis]: sign * (boundary + CLEARANCE + GRID),
    });
  }
  return box;
}

/** The gap a parent's existing neighbour on this side already uses. */
export function siblingGap(parent, neighbours, side) {
  const direction = SIDES[side] || SIDES.right;
  const axis = direction.x ? "x" : "y";
  const span = axis === "x" ? "width" : "height";
  const gaps = neighbours
    .map(
      (n) =>
        (n[axis] - parent[axis]) * direction[axis] -
        (n[span] + parent[span]) / 2,
    )
    .filter((gap) => gap >= CLEARANCE && gap <= 200);
  return gaps.length ? Math.min(...gaps) : DEFAULT_GAP;
}

/**
 * The offset the previous copies ended up at, so moving one copy teaches the
 * next. Any other selection starts over.
 */
export function learnedOffset(previous, selection, nodes) {
  if (
    !previous ||
    previous.size !== selection.size ||
    [...selection].some((id) => !previous.has(id))
  )
    return null;
  let offset = null;
  for (const [id, origin] of previous) {
    const at = nodes.find((n) => n.id === id)?.position;
    if (!at) return null;
    const next = { x: at.x - origin.x, y: at.y - origin.y };
    if (
      offset &&
      (Math.abs(offset.x - next.x) > 0.5 || Math.abs(offset.y - next.y) > 0.5)
    )
      return null;
    offset ??= next;
  }
  return offset && (offset.x || offset.y) ? offset : null;
}

export function duplicateOffset(nodes, occupied, snap, preferred) {
  const bounds = (axis, size) => [
    Math.min(...nodes.map((n) => n.position[axis] - n.size[size] / 2)),
    Math.max(...nodes.map((n) => n.position[axis] + n.size[size] / 2)),
  ];
  const [left, right] = bounds("x", "width");
  const [top, bottom] = bounds("y", "height");
  const gap = GRID;
  const obstacles = occupied.map(
    ({ position: { x, y }, size: { width, height } }) => ({
      left: x - width / 2 - right - gap,
      right: x + width / 2 - left + gap,
      top: y - height / 2 - bottom - gap,
      bottom: y + height / 2 - top + gap,
    }),
  );
  const boundary = (value, outward) =>
    snap ? Math[outward](value / GRID) * GRID : value;
  const xs = new Set([0]),
    ys = new Set([0]);
  for (const box of obstacles) {
    xs.add(boundary(box.left, "floor"));
    xs.add(boundary(box.right, "ceil"));
    ys.add(boundary(box.top, "floor"));
    ys.add(boundary(box.bottom, "ceil"));
  }
  // A taught offset may sit closer than the default gap, so only a real
  // overlap rejects it. The next free step in the same direction comes second.
  if (
    preferred &&
    Number.isFinite(preferred.x) &&
    Number.isFinite(preferred.y) &&
    (preferred.x || preferred.y)
  )
    for (let step = 1; step <= 12; step++) {
      const next = { x: preferred.x * step, y: preferred.y * step };
      if (
        !obstacles.some(
          (b) =>
            next.x > b.left + gap &&
            next.x < b.right - gap &&
            next.y > b.top + gap &&
            next.y < b.bottom - gap,
        )
      )
        return next;
    }
  let best = { x: 0, y: 0 },
    distance = Infinity;
  for (const x of xs)
    for (const y of ys) {
      const d = x * x + y * y;
      if (
        d > distance ||
        (d === distance && (best.x > x || (best.x === x && best.y >= y))) ||
        obstacles.some(
          (b) => x > b.left && x < b.right && y > b.top && y < b.bottom,
        )
      )
        continue;
      best = { x, y };
      distance = d;
    }
  return best;
}
