/**
 * Which object a press is meant for. Geometry first, then forgiveness measured
 * in screen pixels, so small things stay easy to hit at every zoom.
 */
const SLOP = 8;
const SMALL = 36;

function distanceTo(box, p) {
  return Math.hypot(
    Math.max(0, Math.abs(p.x - box.x) - box.width / 2),
    Math.max(0, Math.abs(p.y - box.y) - box.height / 2),
  );
}

/** `direct` is the object drawn under the pointer, if any. */
export function pickNode(nodes, p, zoom, direct = null) {
  if (direct && nodes.get(direct)?.shape !== "frame") return direct;
  let best = direct,
    distance = Infinity;
  for (const n of nodes.values()) {
    if (n.shape === "frame") continue;
    const small =
      n.shape === "text" || Math.min(n.width, n.height) * zoom < SMALL;
    const gap = distanceTo(n, p) * zoom;
    if (gap <= (small ? SLOP : SLOP / 2) && gap <= distance) {
      best = n.id;
      distance = gap;
    }
  }
  return best;
}

/** The object a connection would attach to: under the pointer, then nearby. */
export function connectionTarget(
  nodes,
  p,
  zoom,
  { exclude, skip = new Set(), magnet = 28, border = 12 } = {},
) {
  let nearest = null,
    distance = Infinity,
    frame = null;
  for (const n of [...nodes.values()].reverse()) {
    if (n.id === exclude || n.shape === "line" || skip.has(n.id)) continue;
    if (n.shape === "frame") {
      const dx = Math.abs(p.x - n.x) - n.width / 2,
        dy = Math.abs(p.y - n.y) - n.height / 2;
      // Only the border accepts connections; the interior belongs to members.
      if (Math.abs(Math.max(dx, dy)) * zoom <= border) frame ??= n.id;
      continue;
    }
    const gap = distanceTo(n, p) * zoom;
    if (gap <= magnet && gap < distance) {
      nearest = n.id;
      distance = gap;
    }
  }
  return nearest || frame;
}

/** Distance from a point to a connector's drawn route. */
export function distanceToRoute(points, p) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = length
      ? Math.max(
          0,
          Math.min(
            1,
            ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length,
          ),
        )
      : 0;
    best = Math.min(
      best,
      Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y)),
    );
  }
  return best;
}
