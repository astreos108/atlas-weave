import { simplify } from "./connector-routing.js";
export function crossesBox(a, b, n, pad = 12) {
  const left = n.x - n.width / 2 - pad,
    right = n.x + n.width / 2 + pad,
    top = n.y - n.height / 2 - pad,
    bottom = n.y + n.height / 2 + pad;
  return a.y === b.y
    ? a.y > top &&
        a.y < bottom &&
        Math.max(a.x, b.x) > left &&
        Math.min(a.x, b.x) < right
    : a.x === b.x
      ? a.x > left &&
        a.x < right &&
        Math.max(a.y, b.y) > top &&
        Math.min(a.y, b.y) < bottom
      : false;
}
const BEND = 36;
const CROSSING = 60;
// Room for an arrowhead between a passing line and a card.
const LEAD = 30;
const CLEAR = 12;
const routeLength = (ps) =>
  ps
    .slice(1)
    .reduce((s, p, i) => s + Math.hypot(p.x - ps[i].x, p.y - ps[i].y), 0);
export const countHits = (ps, boxes, pad = 12) =>
  boxes.reduce(
    (sum, n) =>
      sum + ps.slice(1).filter((p, i) => crossesBox(ps[i], p, n, pad)).length,
    0,
  );
/**
 * The shortest right-angled way around whatever the route runs into, counting
 * a bend as extra length. Obstacles join the search only once a route touches
 * them, so the search stays small and distant cards never affect it. `ends`
 * are the two connected cards: a detour may not cut through them either.
 */
export function avoidObstacles(points, obstacles, ends = [], lines = []) {
  if (points.length < 2 || !obstacles.length || !countHits(points, obstacles))
    return points;
  const start = points[0],
    end = points.at(-1),
    leave = heading(start, points[1]),
    arrive = heading(end, points.at(-2));
  if (!leave || !arrive) return points;
  const known = new Set(obstacles.filter((n) => countHits(points, [n])));
  let best = points;
  for (let round = 0; round < 8 && known.size <= 40; round++) {
    const route = search(points, leave, arrive, [...known], ends, lines);
    if (!route) break;
    best = route;
    const met = obstacles.filter(
      (n) => !known.has(n) && countHits(route, [n], CLEAR),
    );
    if (!met.length) return route;
    for (const n of met) known.add(n);
  }
  const cost = (ps) =>
    countHits(ps, obstacles, CLEAR) * 1e6 + routeLength(ps) + ps.length * BEND;
  return cost(best) < cost(points) ? best : points;
}
function heading(a, b) {
  if (a.x !== b.x && a.y !== b.y) return null;
  const x = Math.sign(b.x - a.x),
    y = Math.sign(b.y - a.y);
  return x || y ? { x, y } : null;
}
/** Dijkstra over the lines that pass just beside each box. */
function search(points, leave, arrive, boxes, ends, others) {
  const start = points[0],
    end = points.at(-1);
  const blocked = (a, b) => boxes.some((n) => crossesBox(a, b, n, CLEAR));
  // The first turn stays where the plain route had it, so branches of one
  // stem still part at the same place.
  const lead = (p, d, bend) => {
    const planned = Math.abs(bend.x - p.x) + Math.abs(bend.y - p.y);
    for (const distance of [Math.min(planned, 60), LEAD, 20, 10, 4]) {
      const at = { x: p.x + d.x * distance, y: p.y + d.y * distance };
      if (!blocked(p, at)) return at;
    }
    return null;
  };
  const from = lead(start, leave, points[1]),
    to = lead(end, arrive, points.at(-2));
  if (!from || !to) return null;
  const lines = (axis, size) =>
    [
      ...new Set([
        from[axis],
        to[axis],
        ...[...boxes, ...ends].flatMap((n) =>
          [LEAD, CLEAR + 2].flatMap((gap) => [
            n[axis] - n[size] / 2 - gap,
            n[axis] + n[size] / 2 + gap,
          ]),
        ),
      ]),
    ].sort((a, b) => a - b);
  const xs = lines("x", "width"),
    ys = lines("y", "height");
  const snug = boxes.map((n) => ({
    left: n.x - n.width / 2 - LEAD + 1,
    right: n.x + n.width / 2 + LEAD - 1,
    top: n.y - n.height / 2 - LEAD + 1,
    bottom: n.y + n.height / 2 + LEAD - 1,
  }));
  const stretches = others.flatMap((route) =>
    route.slice(1).map((p, i) => [route[i], p]),
  );
  /** What a stretch costs besides its length: crossings and tight squeezes. */
  const toll = (ax, ay, bx, by) => {
    const l = Math.min(ax, bx),
      r = Math.max(ax, bx),
      t = Math.min(ay, by),
      b = Math.max(ay, by);
    let extra = 0;
    for (const s of snug)
      if (r > s.left && l < s.right && b > s.top && t < s.bottom) {
        extra = (r - l + b - t) * 0.4;
        break;
      }
    for (const [p, q] of stretches)
      if (
        t === b
          ? p.x === q.x &&
            p.x > l &&
            p.x <= r &&
            t > Math.min(p.y, q.y) &&
            t < Math.max(p.y, q.y)
          : p.y === q.y &&
            p.y > t &&
            p.y <= b &&
            l > Math.min(p.x, q.x) &&
            l < Math.max(p.x, q.x)
      )
        extra += CROSSING;
    return extra;
  };
  const solid = [
    ...boxes.map((n) => [n, CLEAR]),
    // The connected cards themselves only need to stay uncut.
    ...ends.map((n) => [n, 2]),
  ].map(([n, pad]) => ({
    left: n.x - n.width / 2 - pad,
    right: n.x + n.width / 2 + pad,
    top: n.y - n.height / 2 - pad,
    bottom: n.y + n.height / 2 + pad,
  }));
  const open = (ax, ay, bx, by) => {
    const l = Math.min(ax, bx),
      r = Math.max(ax, bx),
      t = Math.min(ay, by),
      b = Math.max(ay, by);
    for (const s of solid)
      if (r > s.left && l < s.right && b > s.top && t < s.bottom) return false;
    return true;
  };
  const rows = ys.length,
    total = xs.length * rows * 2;
  const cost = new Float64Array(total).fill(Infinity),
    previous = new Int32Array(total).fill(-1),
    done = new Uint8Array(total);
  const id = (xi, yi, flat) => (xi * rows + yi) * 2 + flat;
  const first = id(xs.indexOf(from.x), ys.indexOf(from.y), leave.x ? 1 : 0);
  const goalAt = id(xs.indexOf(to.x), ys.indexOf(to.y), 0);
  // Turning at the first point is free: the route bends there anyway.
  const heap = [
    [0, first],
    [0, first ^ 1],
  ];
  cost[first] = cost[first ^ 1] = 0;
  const push = (item) => {
    let i = heap.push(item) - 1;
    while (i) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let next = i * 2 + 1;
        if (next >= heap.length) break;
        if (next + 1 < heap.length && heap[next + 1][0] < heap[next][0]) next++;
        if (heap[i][0] <= heap[next][0]) break;
        [heap[next], heap[i]] = [heap[i], heap[next]];
        i = next;
      }
    }
    return top;
  };
  let goal = -1;
  while (heap.length) {
    const [spent, at] = pop();
    if (done[at]) continue;
    done[at] = 1;
    if (at >> 1 === goalAt >> 1) {
      goal = at;
      break;
    }
    const flat = at & 1,
      cell = at >> 1,
      xi = Math.floor(cell / rows),
      yi = cell % rows;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = xi + dx,
        ny = yi + dy;
      if (nx < 0 || ny < 0 || nx >= xs.length || ny >= rows) continue;
      // Never turn straight back into the card the line just left.
      if (at >> 1 === first >> 1 && dx === -leave.x && dy === -leave.y)
        continue;
      if (!open(xs[xi], ys[yi], xs[nx], ys[ny])) continue;
      const turn = dx ? 1 : 0,
        next = id(nx, ny, turn);
      let price =
        spent +
        Math.abs(xs[nx] - xs[xi]) +
        Math.abs(ys[ny] - ys[yi]) +
        (turn === flat ? 0 : BEND);
      if (price >= cost[next]) continue;
      price += toll(xs[xi], ys[yi], xs[nx], ys[ny]);
      if (next >> 1 === goalAt >> 1) {
        if (dx === arrive.x && dy === arrive.y) continue;
        if (turn !== (arrive.x ? 1 : 0)) price += BEND;
      }
      if (price >= cost[next]) continue;
      cost[next] = price;
      previous[next] = at;
      push([price, next]);
    }
  }
  if (goal < 0) return null;
  const path = [end];
  for (let at = goal; at >= 0; at = previous[at]) {
    const cell = at >> 1;
    path.push({ x: xs[Math.floor(cell / rows)], y: ys[cell % rows] });
  }
  path.push(start);
  return simplify(path.reverse());
}
export function roundedPath(points, radius = 9) {
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1],
      b = points[i],
      c = points[i + 1],
      u = Math.hypot(b.x - a.x, b.y - a.y),
      v = Math.hypot(c.x - b.x, c.y - b.y),
      r = Math.min(radius, u / 2, v / 2);
    if (!u || !v) continue;
    const p = {
        x: b.x + ((a.x - b.x) * r) / u,
        y: b.y + ((a.y - b.y) * r) / u,
      },
      q = { x: b.x + ((c.x - b.x) * r) / v, y: b.y + ((c.y - b.y) * r) / v };
    d += ` L ${p.x} ${p.y} Q ${b.x} ${b.y} ${q.x} ${q.y}`;
  }
  return d + ` L ${points.at(-1).x} ${points.at(-1).y}`;
}
