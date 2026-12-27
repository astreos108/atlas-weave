const NEARBY = 160;
/**
 * World coordinates; thresholds are converted from screen pixels by the caller.
 * Peers may carry `rank`: lower ranks (the active group) win over higher ones,
 * then nearby peers win over distant ones, then the smallest correction wins.
 */
export function alignMove(box, others, threshold = 6) {
  const result = { x: 0, y: 0, guides: [], matched: { x: false, y: false } };
  const spacings = [];
  const candidates = [...others];
  for (const axis of ["x", "y"]) {
    const size = axis === "x" ? "width" : "height",
      cross = axis === "x" ? "y" : "x",
      crossSize = axis === "x" ? "height" : "width";
    const matches = [];
    for (const n of candidates) {
      const gap = Math.max(
        0,
        Math.abs(n[cross] - box[cross]) - (n[crossSize] + box[crossSize]) / 2,
      );
      // A remote row must not pull a card away from its nearby peers.
      if (gap > Math.max(240, box[crossSize] * 3, n[crossSize] * 3)) continue;
      for (const a of [-0.5, 0, 0.5])
        for (const b of [-0.5, 0, 0.5]) {
          const value = n[axis] + b * n[size],
            delta = value - (box[axis] + a * box[size]);
          if (Math.abs(delta) <= threshold)
            matches.push({
              delta,
              value,
              gap,
              tier: (n.rank || 0) * 2 + (gap > NEARBY ? 1 : 0),
              start:
                Math.min(
                  box[cross] - box[crossSize] / 2,
                  n[cross] - n[crossSize] / 2,
                ) - 16,
              end:
                Math.max(
                  box[cross] + box[crossSize] / 2,
                  n[cross] + n[crossSize] / 2,
                ) + 16,
            });
        }
    }
    matches.sort(
      (a, b) =>
        a.tier - b.tier ||
        Math.abs(a.delta) - Math.abs(b.delta) ||
        a.gap - b.gap,
    );
    // Match the gap between two nearby peers when extending a row/column,
    // or place the moving card exactly between its two neighbors.
    const row = candidates
      .filter(
        (n) =>
          Math.abs(n[cross] - box[cross]) <=
          (n[crossSize] + box[crossSize]) / 2,
      )
      .sort((a, b) => a[axis] - b[axis]);
    let spacing = null;
    for (let i = 0; i < row.length - 1; i++) {
      const a = row[i],
        b = row[i + 1];
      const start = a[axis] + a[size] / 2,
        end = b[axis] - b[size] / 2;
      const gap = end - start;
      if (gap < 0 || gap > 400) continue;
      const targets = [
        start + gap / 2,
        b[axis] + b[size] / 2 + gap + box[size] / 2,
        a[axis] - a[size] / 2 - gap - box[size] / 2,
      ];
      for (const target of targets) {
        if (target === targets[0] && gap < box[size]) continue;
        const delta = target - box[axis];
        if (
          Math.abs(delta) <= threshold &&
          (!spacing || Math.abs(delta) < Math.abs(spacing.delta))
        )
          spacing = { delta, start, end, a, b, target };
      }
    }
    if (
      spacing &&
      (!matches.length || Math.abs(spacing.delta) < Math.abs(matches[0].delta))
    ) {
      result[axis] = spacing.delta;
      result.matched[axis] = true;
      spacings.push({ ...spacing, axis, cross, size });
    } else if (matches.length) {
      result[axis] = matches[0].delta;
      result.matched[axis] = true;
      for (const match of matches.filter(
        (m) => Math.abs(m.delta - result[axis]) < 0.01,
      ))
        result.guides.push({ axis, ...match });
    }
  }
  // Drawn last: the gap markers belong on the line the card ends up on.
  for (const { axis, cross, size, start, end, a, b, target } of spacings) {
    const value = box[cross] + result[cross];
    const line = (from, to) => ({
      axis: cross,
      value,
      start: Math.min(from, to),
      end: Math.max(from, to),
      kind: "spacing",
    });
    if (target > a[axis] && target < b[axis]) {
      result.guides.push(
        line(start, target - box[size] / 2),
        line(target + box[size] / 2, end),
      );
      continue;
    }
    const near = target > b[axis] ? b : a;
    const direction = target > near[axis] ? 1 : -1;
    result.guides.push(
      line(start, end),
      line(
        near[axis] + (direction * near[size]) / 2,
        target - (direction * box[size]) / 2,
      ),
    );
  }
  return result;
}
