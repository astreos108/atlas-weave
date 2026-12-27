const DIRECTIONS = {
  right: ["x", 1],
  left: ["x", -1],
  bottom: ["y", 1],
  top: ["y", -1],
};
/**
 * The idea an arrow key leads to. Connected ideas come first, so the arrows
 * follow the map; otherwise the nearest idea in that direction.
 */
export function neighbourInDirection(nodes, edges, from, side) {
  const ideas = nodes.filter((n) => n.shape !== "line");
  const current = ideas.find((n) => n.id === from);
  if (!current)
    return (
      [...ideas]
        .filter((n) => n.shape !== "frame")
        .sort((a, b) => a.y - b.y || a.x - b.x)[0] || ideas[0]
    )?.id;
  const linked = new Set(
    edges.flatMap((e) =>
      e.from === from ? [e.to] : e.to === from ? [e.from] : [],
    ),
  );
  const [axis, sign] = DIRECTIONS[side],
    across = axis === "x" ? "y" : "x";
  const ranked = ideas
    .filter((n) => n.id !== from && n.shape !== "frame")
    .map((n) => {
      const along = (n[axis] - current[axis]) * sign,
        off = Math.abs(n[across] - current[across]);
      const related = linked.has(n.id);
      return {
        id: n.id,
        // A linked idea counts even when it is well off the axis.
        ahead: along > 1 && (related || along >= off * 0.5),
        score: along + off * 2 - (related ? 100000 : 0),
      };
    })
    .filter((n) => n.ahead)
    .sort((a, b) => a.score - b.score);
  return ranked[0]?.id ?? null;
}
