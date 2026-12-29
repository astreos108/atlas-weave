/** Give new ideas a place of their own, without moving anything already there. */
import { frameOwners, FRAME_TITLE_SPACE } from "./board-actions.js";
import { tidyBranch } from "./branches.js";

const GRID = 20,
  CLEARANCE = 40,
  GAP = 80,
  COLUMN = 1000;
const FORWARD = {
  LR: { axis: "x", sign: 1 },
  RL: { axis: "x", sign: -1 },
  TD: { axis: "y", sign: 1 },
  TB: { axis: "y", sign: 1 },
  BT: { axis: "y", sign: -1 },
};
const boxOf = (n) => {
  const title = n.shape === "frame" ? FRAME_TITLE_SPACE : 0;
  return {
    x: n.position.x,
    y: n.position.y - title / 2,
    width: n.size.width,
    height: n.size.height + title,
  };
};
const touches = (a, b, clearance) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + clearance &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 + clearance;

/** Pairs of shapes that cover each other, where at least one is in `ids`. */
export function overlaps(model, ids) {
  const chosen = new Set(ids);
  const shapes = model.nodes.filter(
    (n) => n.position && n.size && !["frame", "line"].includes(n.shape),
  );
  return shapes.flatMap((a, i) =>
    shapes
      .slice(i + 1)
      .filter(
        (b) =>
          (chosen.has(a.id) || chosen.has(b.id)) &&
          touches(boxOf(a), boxOf(b), 0),
      )
      .map((b) => [a.id, b.id]),
  );
}

/** Move `block` as one piece to the free spot closest to where it is. */
function settle(block, obstacles, across, outward) {
  const free = (dx, dy) =>
    !block.some((n) => {
      const box = boxOf(n);
      box.x += dx;
      box.y += dy;
      return obstacles.some((other) => touches(box, other, CLEARANCE));
    });
  const shift = (along, side) =>
    across === "x"
      ? { x: side, y: along * outward }
      : { x: along * outward, y: side };
  // Beside its siblings first; further out only when that is much too far.
  for (let along = 0; along <= 6000; along += 200)
    for (let step = 0; step <= 1200; step += GRID)
      for (const side of step ? [step, -step] : [0]) {
        const { x, y } = shift(along, side);
        if (!free(x, y)) continue;
        for (const n of block)
          n.position = { x: n.position.x + x, y: n.position.y + y };
        return;
      }
  throw new Error("No free space for the new shapes. Give them a position");
}

/**
 * Place every shape in `ids` that has no position. Shapes connected to one
 * another are laid out as a branch; the branch goes beside the shape it hangs
 * from, or beside the rest of the board when it hangs from nothing.
 */
export function placeNew(model, ids) {
  const waiting = new Map(
    model.nodes
      .filter((n) => ids.has(n.id) && !n.position)
      .map((n) => [n.id, n]),
  );
  if (!waiting.size) return;
  const settled = () => model.nodes.filter((n) => n.position && n.size);
  const forward = FORWARD[model.direction] || FORWARD.LR;
  const across = forward.axis === "x" ? "y" : "x";
  const span = forward.axis === "x" ? "width" : "height";

  /** Collect a branch breadth first, so siblings stay in the order given. */
  const collect = (starts) => {
    const levels = [],
      parents = [];
    let level = starts.filter(({ id }) => waiting.has(id));
    while (level.length) {
      const nodes = [];
      for (const { id, parent } of level) {
        if (!waiting.has(id)) continue;
        nodes.push(waiting.get(id));
        parents.push({ from: parent, to: id });
        waiting.delete(id);
      }
      levels.push(nodes);
      level = nodes.flatMap((n) =>
        model.edges
          .filter((e) => e.from === n.id || e.to === n.id)
          .map((e) => ({ id: e.from === n.id ? e.to : e.from, parent: n.id })),
      );
    }
    return { levels, parents };
  };
  /** Lay a branch out around its root in a world of its own. */
  const arrange = (root, { levels, parents }, sign) => {
    const nodes = levels.flat();
    levels.forEach((level, depth) =>
      level.forEach((n, i) => {
        n.position = {
          [forward.axis]:
            root.position[forward.axis] + sign * COLUMN * (depth + 1),
          [across]: root.position[across] + i,
        };
      }),
    );
    const branch = {
      direction: model.direction,
      nodes: [{ ...root, shape: "rect" }, ...nodes],
      edges: parents.filter(({ from }) => from),
    };
    if (branch.edges.length)
      tidyBranch(branch, root.id, { along: GAP, across: CLEARANCE });
    for (const n of nodes)
      n.position = {
        x: Math.round(n.position.x / GRID) * GRID,
        y: Math.round(n.position.y / GRID) * GRID,
      };
    return nodes;
  };
  const obstacles = (root) => {
    const owners = frameOwners(model),
      around = new Set();
    for (let f = root && owners.get(root.id); f; f = owners.get(f.id))
      around.add(f.id);
    return settled()
      .filter((n) => !around.has(n.id))
      .map(boxOf);
  };

  let progress = true;
  while (progress) {
    progress = false;
    for (const root of settled())
      for (const [near, far, sign] of [
        ["from", "to", forward.sign],
        ["to", "from", -forward.sign],
      ]) {
        const starts = model.edges
          .filter((e) => e[near] === root.id && waiting.has(e[far]))
          .map((e) => ({ id: e[far], parent: root.id }));
        if (!starts.length) continue;
        const taken = obstacles(root);
        settle(arrange(root, collect(starts), sign), taken, across, sign);
        progress = true;
      }
    if (progress || !waiting.size) continue;
    // Nothing left hangs from the board: start a branch beside it.
    const root =
      [...waiting.values()].find(
        (n) => !model.edges.some((e) => e.to === n.id && waiting.has(e.from)),
      ) || waiting.values().next().value;
    const placed = settled().map(boxOf);
    waiting.delete(root.id);
    root.position = { x: 0, y: 0 };
    if (placed.length) {
      const start = Math.min(
          ...placed.map((b) => forward.sign * b[forward.axis] - b[span] / 2),
        ),
        height = across === "y" ? "height" : "width",
        end = Math.max(...placed.map((b) => b[across] + b[height] / 2));
      const snap = (value) => Math.ceil(value / GRID) * GRID;
      root.position = {
        [forward.axis]: forward.sign * snap(start + root.size[span] / 2),
        [across]: snap(end + GAP + root.size[height] / 2),
      };
    }
    const branch = collect(
      model.edges
        .filter((e) => e.from === root.id || e.to === root.id)
        .map((e) => ({
          id: e.from === root.id ? e.to : e.from,
          parent: root.id,
        })),
    );
    const block = [root, ...arrange(root, branch, forward.sign)];
    if (placed.length) settle(block, placed, across, forward.sign);
    progress = true;
  }
}
