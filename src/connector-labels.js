import { pathMidpoint } from "./connector-routing.js";
/** Where a connector's label sits. A label always belongs to its own line. */
export function pointAlong(points, fraction) {
  const lengths = points
    .slice(1)
    .map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let left = lengths.reduce((a, b) => a + b, 0) * fraction;
  for (const [i, length] of lengths.entries()) {
    if (left <= length || i === lengths.length - 1) {
      const t = length ? Math.min(1, left / length) : 0,
        a = points[i],
        b = points[i + 1];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= length;
  }
  return { ...points[0] };
}
/** The closest place on a route: the point and how far along it is (0 to 1). */
export function nearestAlong(points, p) {
  let best = null,
    before = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      length = Math.hypot(b.x - a.x, b.y - a.y),
      t = length
        ? Math.max(
            0,
            Math.min(
              1,
              ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) /
                length ** 2,
            ),
          )
        : 0,
      x = a.x + (b.x - a.x) * t,
      y = a.y + (b.y - a.y) * t,
      distance = Math.hypot(p.x - x, p.y - y);
    if (!best || distance < best.distance)
      best = { x, y, distance, length: before + length * t };
    before += length;
  }
  return best && { ...best, at: before ? best.length / before : 0 };
}
/** The point a saved label offset is measured from. */
export const labelAnchor = (points, edge) =>
  edge.labelAt === undefined
    ? pathMidpoint(points)
    : pointAlong(points, edge.labelAt);

const overlap = (a, b, gap) =>
  a.x < b.x + b.width + gap &&
  a.x + a.width > b.x - gap &&
  a.y < b.y + b.height + gap &&
  a.y + a.height > b.y - gap;
/** Labels are drawn resting on their line, so their middle is this far up. */
const LIFT = 11;
const touches = (route, box) =>
  route.some((b, i) => {
    const a = route[i - 1];
    return (
      a &&
      Math.max(a.x, b.x) > box.x &&
      Math.min(a.x, b.x) < box.x + box.width &&
      Math.max(a.y, b.y) > box.y &&
      Math.min(a.y, b.y) < box.y + box.height
    );
  });
/** The box a label of this size covers when anchored at a point. */
export const labelBox = (p, size) => ({
  x: p.x - size.width / 2,
  y: p.y - LIFT - size.height / 2,
  width: size.width,
  height: size.height,
});
/**
 * Picks a place on the line, away from cards, other labels and other lines.
 * On a shared stem only the branch that is this line's alone counts, because
 * a label on the common part would seem to name every branch.
 */
export function placeLabel(points, size, { cards, labels, lines, siblings }) {
  const spots = [];
  const near = (p) =>
    siblings.some((route) => nearestAlong(route, p).distance < 3);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      length = Math.hypot(b.x - a.x, b.y - a.y),
      room =
        Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? size.width : size.height;
    for (let k = 1; k < 12; k++) {
      const t = k / 12,
        p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const spare = Math.min(t, 1 - t) * length - room / 2;
      spots.push({ p, spare, flat: a.y === b.y, shared: near(p) });
    }
  }
  const own = spots.some((s) => !s.shared)
    ? spots.filter((s) => !s.shared)
    : spots;
  const centre = own.length
    ? own[Math.floor(own.length / 2)].p
    : pathMidpoint(points);
  const rate = (p) => {
    const box = labelBox(p, size);
    let cost = (Math.abs(p.x - centre.x) + Math.abs(p.y - centre.y)) * 0.3;
    for (const card of cards) if (overlap(box, card, 6)) cost += 1000;
    for (const label of labels) if (overlap(box, label, 6)) cost += 1500;
    for (const route of lines) if (touches(route, box)) cost += 250;
    return cost;
  };
  let best = null,
    score = Infinity;
  const consider = (p, extra) => {
    const cost = rate(p) + extra;
    if (cost < score) {
      score = cost;
      best = p;
    }
  };
  // Keep clear of bends and arrowheads where the stretch allows it.
  for (const { p, spare } of own) consider(p, Math.max(0, 16 - spare) * 6);
  // A line too short for its label gets it alongside, as close as possible.
  for (let away = 8; score >= 1000 && away <= 408; away += 40)
    for (const { p, flat } of own)
      for (const sign of [-1, 1])
        consider(
          flat
            ? {
                x: p.x,
                y: p.y + LIFT + sign * (size.height / 2 + away),
              }
            : { x: p.x + sign * (size.width / 2 + away), y: p.y },
          away,
        );
  return best ? { ...best } : pathMidpoint(points);
}
/** How far a label sits from its line, and the thread that ties it there. */
export function labelTether(points, p, size) {
  const box = labelBox(p, size),
    middle = { x: p.x, y: p.y - LIFT },
    at = nearestAlong(points, middle);
  const x = Math.max(box.x, Math.min(box.x + box.width, at.x)),
    y = Math.max(box.y, Math.min(box.y + box.height, at.y));
  return {
    from: { x, y },
    to: { x: at.x, y: at.y },
    gap: Math.hypot(at.x - x, at.y - y),
  };
}
