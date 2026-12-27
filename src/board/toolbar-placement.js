/** Space kept between a toolbar and whatever it must not cover. */
const GAP = 6;
/** A toolbar stays where it was unless another place is this much closer. */
const SETTLE = 24;
/** Skipping past a neighbor reads as belonging to it, so rows cost more. */
const ROW_COST = 3;
/** Rows examined, nearest first. */
const ROWS = 64;

const overlaps = (a, b) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
/**
 * Where a toolbar goes, as a top-left corner in screen units.
 *
 * `wanted` lists preferred corners, best first. The closest place that covers
 * no obstacle wins. When cards fill the view and no place is free, the toolbar
 * docks at the edge farther from the work, so close neighbors stay visible.
 * `previous` keeps the toolbar still while the view or the text changes.
 */
export function placeToolbar({
  size,
  wanted,
  obstacles,
  bounds,
  previous = null,
}) {
  const right = Math.max(bounds.x, bounds.x + bounds.width - size.width),
    bottom = Math.max(bounds.y, bounds.y + bounds.height - size.height),
    fit = (p) => ({
      x: clamp(p.x, bounds.x, right),
      y: clamp(p.y, bounds.y, bottom),
    });
  const near = obstacles.filter((o) => overlaps(o, bounds));
  let best = null,
    cost = Infinity;
  const consider = (x, y, blocking, bonus = 0) => {
    let total = Infinity;
    // Later choices are equally good places, only slightly less expected.
    for (let i = 0; i < wanted.length; i++)
      total = Math.min(
        total,
        Math.hypot(x - wanted[i].x, (y - wanted[i].y) * ROW_COST) +
          i * GAP -
          bonus,
      );
    if (total >= cost) return;
    const place = { x, y, ...size };
    if (blocking.some((o) => overlaps(place, o))) return;
    best = { x, y };
    cost = total;
  };
  if (previous) {
    const p = fit(previous);
    consider(p.x, p.y, near, SETTLE);
  }
  for (const p of wanted.map(fit)) consider(p.x, p.y, near);
  if (cost <= GAP) return best;
  // Beside each obstacle, with a gap, or touching it when space is tight.
  const beside = (start, length, own, low, high) => [
    clamp(start - own - GAP, low, high),
    clamp(start - own, low, high),
    clamp(start + length, low, high),
    clamp(start + length + GAP, low, high),
  ];
  const away = (y) =>
    ROW_COST * Math.min(...wanted.map((w) => Math.abs(y - w.y)));
  const rows = [
    ...new Set([
      ...wanted.map((w) => fit(w).y),
      bottom,
      ...near.flatMap((o) =>
        beside(o.y, o.height, size.height, bounds.y, bottom),
      ),
    ]),
  ]
    .map((y) => ({ y, away: away(y) }))
    .sort((a, b) => a.away - b.away)
    .slice(0, ROWS);
  for (const { y, away } of rows) {
    if (away >= cost) break;
    const row = near.filter(
      (o) => Math.min(y + size.height, o.y + o.height) - Math.max(y, o.y) > 0.5,
    );
    for (const w of wanted) consider(fit(w).x, y, row);
    for (const o of row)
      for (const x of beside(o.x, o.width, size.width, bounds.x, right))
        consider(x, y, row);
  }
  if (best) return best;
  const x = clamp(wanted[0].x, bounds.x, right);
  return Math.abs(wanted[0].y - bounds.y) > Math.abs(bottom - wanted[0].y)
    ? { x, y: bounds.y }
    : { x, y: bottom };
}
