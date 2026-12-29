import { nearestAttachment, simplify, SIDES } from "./connector-routing.js";
import { countHits } from "./smart-routing.js";
import { routeConnection, wireGeometry } from "./connector-geometry.js";
/**
 * Ports, shared stems, lanes and hops are a projection of the whole board.
 * Sides, ratios and bends somebody chose stay authoritative.
 */
const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };
const NAMES = Object.keys(SIDES);
const routed = (e) => ["auto", "orthogonal"].includes(e.routing);
const automatic = (e, a, b) =>
  a && b && a !== b && routed(e) && !e.waypoints?.length;
const obstaclesFor = (nodes, e) =>
  [...nodes.values()].filter(
    (n) => n.shape !== "frame" && n.id !== e.from && n.id !== e.to,
  );
/** Free space between a card's side and the other card, along that side. */
function clearance(n, other, side) {
  const v = SIDES[side];
  return v.x
    ? (other.x - n.x) * v.x - (n.width + other.width) / 2
    : (other.y - n.y) * v.y - (n.height + other.height) / 2;
}
const centreSides = (a, b) =>
  Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
    ? b.x >= a.x
      ? ["right", "left"]
      : ["left", "right"]
    : b.y >= a.y
      ? ["bottom", "top"]
      : ["top", "bottom"];

/**
 * Which sides an automatic connector uses. Short, straight and unobstructed
 * wins; siblings agree on a side; arrows in and out keep to different sides.
 * Direct neighbours choose first, so a long return path gives way to them.
 */
function chooseSides(edges, nodes) {
  const groups = new Map(),
    pending = [];
  const join = (key, item) => {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  };
  for (const [index, e] of edges.entries()) {
    const a = nodes.get(e.from),
      b = nodes.get(e.to);
    if (!a || !b) continue;
    if (!automatic(e, a, b)) {
      const [from, to] = centreSides(a, b);
      e.fromSide ||=
        (e.fromRatio === 0 ? nearestAttachment(a, b).side : null) || from;
      e.toSide ||=
        (e.toRatio === 0 ? nearestAttachment(b, a).side : null) || to;
    }
    join("from:" + e.from, { index, side: e.fromSide, n: a, other: b });
    join("to:" + e.to, { index, side: e.toSide, n: b, other: a });
    if (e.fromSide && e.toSide) continue;
    // A zero ratio without a side means "wherever faces the other card".
    if (!e.fromSide) delete e.fromRatio;
    if (!e.toSide) delete e.toRatio;
    pending.push({ index, e, a, b });
  }
  const agreement = (key, index, side) => {
    const group = groups.get(key),
      own = group.find((item) => item.index === index),
      others = group.filter((item) => item !== own);
    if (!others.length || clearance(own.n, own.other, side) <= 0) return 0;
    return (
      others.filter((item) =>
        item.side
          ? item.side === side
          : clearance(item.n, item.other, side) > 0,
      ).length / others.length
    );
  };
  const used = new Map();
  const use = (e) => {
    for (const [id, side, role] of [
      [e.from, e.fromSide, "from"],
      [e.to, e.toSide, "to"],
    ]) {
      const key = `${id}:${side}`;
      if (!used.has(key)) used.set(key, []);
      used.get(key).push({ role, pair: [e.from, e.to] });
    }
  };
  // Two lines between the same cards run side by side; that is no conflict.
  const conflicts = (id, side, role, e) =>
    (used.get(`${id}:${side}`) || []).some(
      (item) =>
        item.role !== role &&
        !(item.pair.includes(e.from) && item.pair.includes(e.to)),
    );
  const options = ({ index, e, a, b }) => {
    const facing = (n, other) =>
      NAMES.filter((side) => clearance(n, other, side) > 0);
    const froms = e.fromSide ? [e.fromSide] : facing(a, b),
      tos = e.toSide ? [e.toSide] : facing(b, a);
    if (!froms.length || !tos.length) {
      const [from, to] = centreSides(a, b);
      return [
        { from: e.fromSide || from, to: e.toSide || to, cost: 0, hits: 0 },
      ];
    }
    const preferred = centreSides(a, b)[0];
    const near = obstaclesFor(nodes, e);
    const rate = (from, to) => {
      const { points } = wireGeometry(a, b, false, {
        ...e,
        fromSide: from,
        toSide: to,
      });
      const path = simplify(points);
      const hits = countHits(path, near);
      let cost =
        (SIDES[from].x ? a.width : a.height) / 2 +
        (SIDES[to].x ? b.width : b.height) / 2 +
        hits * 260;
      for (let i = 1; i < path.length; i++)
        cost +=
          Math.abs(path[i].x - path[i - 1].x) +
          Math.abs(path[i].y - path[i - 1].y) +
          30;
      const agreed =
        agreement("from:" + e.from, index, from) +
        agreement("to:" + e.to, index, to);
      // A corner saves a bend but cannot join its siblings' stem.
      if (from !== OPPOSITE[to]) cost += agreed ? 110 : 60;
      if (from !== preferred) cost += 30;
      cost -= 150 * agreed;
      return { from, to, cost, hits };
    };
    const list = froms.flatMap((from) => tos.map((to) => rate(from, to)));
    list.around = () => {
      const more = [];
      for (const side of NAMES) {
        const pairs = [
          [e.fromSide || side, e.toSide || side],
          ...froms.map((from) => [from, e.toSide || side]),
          ...tos.map((to) => [e.fromSide || side, to]),
        ];
        for (const [from, to] of pairs)
          if (![...list, ...more].some((o) => o.from === from && o.to === to))
            more.push(rate(from, to));
      }
      return more;
    };
    return list;
  };
  for (const e of edges)
    if (nodes.has(e.from) && nodes.has(e.to) && e.fromSide && e.toSide) use(e);
  for (const item of pending) {
    item.options = options(item);
    item.first = Math.min(...item.options.map((o) => o.cost));
  }
  pending.sort((x, y) => x.first - y.first || x.index - y.index);
  for (const { e, options: list } of pending) {
    const total = (o) =>
      o.cost +
      (conflicts(e.from, o.from, "from", e) ? 130 : 0) +
      (conflicts(e.to, o.to, "to", e) ? 130 : 0);
    const best = (candidates) =>
      candidates.reduce((x, y) => (total(y) < total(x) ? y : x));
    let choice = best(list);
    if (list.around && (choice.hits || total(choice) > choice.cost))
      choice = best([choice, ...list.around()]);
    e.fromSide = choice.from;
    e.toSide = choice.to;
    use(e);
  }
}

export function projectedEdges(edges, nodes) {
  const result = edges.map((e) => ({ ...e }));
  chooseSides(result, nodes);
  const sides = new Map();
  for (const [index, e] of result.entries()) {
    const a = nodes.get(e.from),
      b = nodes.get(e.to);
    if (!a || !b) continue;
    for (const [prefix, n, other] of [
      ["from", a, b],
      ["to", b, a],
    ]) {
      const side = e[prefix + "Side"];
      const key = n.id + ":" + side;
      if (!sides.has(key)) sides.set(key, []);
      sides.get(key).push({
        index,
        prefix,
        n,
        other,
        coordinate: SIDES[side].x ? other.y : other.x,
      });
    }
  }
  const stems = findStems(sides, result);
  for (const [key, group] of sides) {
    // One slot per line, or per stem that several lines share.
    const slots = new Map();
    for (const end of group) {
      const stem = stems.get(end.index);
      const name = stem?.key === key + end.prefix ? stem.key : end.index;
      const slot = name + ":" + end.prefix;
      if (!slots.has(slot)) slots.set(slot, []);
      slots.get(slot).push(end);
    }
    const ordered = [...slots.values()]
      .map((ends) => ({
        ends,
        at: ends.reduce((sum, end) => sum + end.coordinate, 0) / ends.length,
      }))
      .sort((x, y) => x.at - y.at || x.ends[0].index - y.ends[0].index);
    const count = ordered.length;
    const mixed = new Set(group.map((end) => end.prefix)).size > 1;
    // Arrows in and out of one side need visibly more room than siblings do.
    const step =
      count > 1 ? Math.min(mixed ? 0.5 : 0.32, 1.4 / (count - 1)) : 0;
    ordered.forEach(({ ends }, i) => {
      for (const { index, prefix } of ends) {
        const e = result[index];
        if (count > 1 || ends.length > 1) e[`_${prefix}Shared`] = true;
        if (ends.length > 1) e._stem = key + prefix;
        else if (count > 1 && e[prefix + "Ratio"] === undefined)
          e[`_${prefix}Slack`] = step * 0.3;
        if (e[prefix + "Ratio"] === undefined || ends.length > 1)
          e[prefix + "Ratio"] = (i - (count - 1) / 2) * step;
      }
    });
  }
  return result;
}
/**
 * One idea leading to several reads as a stem that branches, and several
 * leading to one as branches that join. That is only unambiguous when the
 * lines look alike, nobody placed their ports or bends by hand, and no line
 * belongs to two stems at once.
 */
function findStems(sides, edges) {
  const candidates = [];
  for (const [key, group] of sides)
    for (const prefix of ["from", "to"]) {
      const looks = new Map();
      for (const end of group) {
        const e = edges[end.index];
        if (
          end.prefix !== prefix ||
          e.routing !== "auto" ||
          e.bidirectional ||
          e.waypoints?.length ||
          e[prefix + "Ratio"] ||
          e.from === e.to ||
          clearance(end.n, end.other, e[prefix + "Side"]) <= 0
        )
          continue;
        const look = `${e.color || ""}:${!!e.dotted}`;
        if (!looks.has(look)) looks.set(look, new Map());
        // A second line to the same card must stay visible beside the first.
        const members = looks.get(look);
        if (!members.has(end.other.id)) members.set(end.other.id, end);
      }
      for (const members of looks.values())
        if (members.size > 1)
          candidates.push({ key: key + prefix, ends: [...members.values()] });
    }
  candidates.sort((a, b) => b.ends.length - a.ends.length);
  const stems = new Map(),
    taken = new Set();
  for (const { key, ends } of candidates) {
    const free = ends.filter((end) => !stems.has(end.index));
    if (free.length < 2 || taken.has(key)) continue;
    taken.add(key);
    const { n } = free[0],
      side = key.slice(n.id.length + 1).replace(/(from|to)$/, ""),
      v = SIDES[side],
      axis = v.x ? "x" : "y",
      sign = v.x + v.y,
      start = n[axis] + (sign * n[v.x ? "width" : "height"]) / 2;
    const room = Math.min(...free.map((end) => clearance(n, end.other, side)));
    const labelled = free.some((end) => edges[end.index].label);
    // Labels sit on the branches, so those get most of the room.
    const reach = labelled
      ? Math.min(room / 2, key.endsWith("to") ? 54 : 26)
      : Math.min(room / 2, 60);
    for (const { index } of free) {
      stems.set(index, { key });
      edges[index]._trunk = start + sign * reach;
    }
  }
  return stems;
}

/**
 * Every connector's route, planned together. Each entry holds the projected
 * edge, its points and the routes its line has to hop over.
 */
export function planConnectors(edges, nodes) {
  const projected = projectedEdges(edges, nodes),
    trunks = new Map(),
    plan = projected.map(() => null);
  // Short lines first: a long return path finds its way around them.
  const order = projected
    .flatMap((edge, index) => {
      const a = nodes.get(edge.from),
        b = nodes.get(edge.to);
      return a && b
        ? [
            {
              edge,
              index,
              a,
              b,
              distance: Math.abs(a.x - b.x) + Math.abs(a.y - b.y),
            },
          ]
        : [];
    })
    .sort((x, y) => x.distance - y.distance || x.index - y.index);
  const others = (edge, index) =>
    plan.flatMap((item, i) =>
      item?.points && i !== index && (!edge._stem || item.stem !== edge._stem)
        ? [item.points]
        : [],
    );
  // Every branch of a stem turns at the same place; the rest of it may move.
  const held = ({ _stem }) =>
    _stem && trunks.has(_stem)
      ? _stem.endsWith("from")
        ? "start"
        : "end"
      : null;
  const movable = ({ edge, points, a, b }) =>
    points && routed(edge) && !edge.waypoints?.length && a !== b;
  const apart = ({ edge, points, a, b }, index) =>
    separateLane(
      points,
      others(edge, index),
      [...obstaclesFor(nodes, edge), a, b],
      held(edge),
    );
  for (const { edge, index, a, b } of order) {
    if (edge._stem && trunks.has(edge._stem))
      edge._trunk = trunks.get(edge._stem);
    const geo = routeConnection(
        a,
        b,
        edge,
        nodes.values(),
        a === b,
        others(edge, index),
      ),
      item = { edge, a, b, geo, points: geo.points, stem: edge._stem };
    if (movable(item)) {
      item.points = apart(item, index);
      if (edge._stem && !trunks.has(edge._stem) && geo.points.length > 2)
        trunks.set(edge._stem, trunkOf(item.points, edge));
    }
    plan[index] = item;
  }
  // A line planned early could not see the ones that came after it.
  for (const stem of trunks.keys()) {
    const branches = plan.flatMap((item, index) =>
      item?.stem === stem && movable(item)
        ? [
            {
              item,
              points: item.points,
              others: others(item.edge, index),
              boxes: [...obstaclesFor(nodes, item.edge), item.a, item.b],
            },
          ]
        : [],
    );
    for (const [item, points] of separateStem(
      branches,
      stem.endsWith("from"),
    ) || [])
      item.points = item.geo.points = points;
  }
  for (const { index } of order) {
    const item = plan[index];
    if (movable(item)) item.points = item.geo.points = apart(item, index);
  }
  return plan;
}
/** Where a stem's branches turn: the first bend seen from the shared port. */
function trunkOf(points, edge) {
  const from = edge._stem.endsWith("from"),
    side = from ? edge.fromSide : edge.toSide,
    corner = from ? points[1] : points.at(-2);
  return SIDES[side].x ? corner.x : corner.y;
}
/**
 * Lines that end together get the same small gap and arrowhead there, so a
 * shared arrow is one arrow and not several sizes on top of each other.
 */
export function stemEnds(plan) {
  const ends = new Map();
  for (const item of plan) {
    if (!item?.stem || !item.points) continue;
    const { points } = item,
      into = item.stem.endsWith("to"),
      [p, q] = into ? points.slice(-2) : points,
      gap = Math.min(GAP, Math.hypot(q.x - p.x, q.y - p.y) / 6),
      known = ends.get(item.stem) || { gap: GAP, tip: TIP };
    ends.set(item.stem, {
      gap: Math.min(known.gap, gap),
      tip: into ? Math.min(known.tip, tipLength(points)) : TIP,
    });
  }
  return ends;
}
const TIP = 14;
const GAP = 9;
/** Arrowhead length in world units, sized so tips never swallow a short run. */
export function tipLength(points, bidirectional = false) {
  const inset = insetEndpoints(points);
  const run = (p, q) => (p && q ? Math.hypot(q.x - p.x, q.y - p.y) : TIP * 4);
  const last = run(inset.at(-2), inset.at(-1));
  const available = !bidirectional
    ? last * 0.8
    : inset.length === 2
      ? last * 0.6
      : Math.min(last, run(inset[0], inset[1])) * 0.8;
  return Math.max(5, Math.min(TIP, available));
}
export function insetEndpoints(points, gap = GAP) {
  if (points.length < 2) return points;
  const ps = points.map((p) => ({ ...p }));
  for (const [i, j] of [
    [0, 1],
    [ps.length - 1, ps.length - 2],
  ]) {
    const a = ps[i],
      b = points[j],
      distance = Math.hypot(b.x - a.x, b.y - a.y),
      d = Math.min(gap, distance / 6);
    if (distance) {
      a.x += ((b.x - a.x) * d) / distance;
      a.y += ((b.y - a.y) * d) / distance;
    }
  }
  return ps;
}
const between = (p, q, r, s) =>
  Math.min(Math.max(p, q), Math.max(r, s)) -
  Math.max(Math.min(p, q), Math.min(r, s));
/** How often a route runs on top of other routes, and how often it crosses. */
function congestion(path, previous) {
  let overlaps = 0,
    crossings = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i],
      b = path[i + 1],
      upright = a.x === b.x;
    for (const route of previous)
      for (let j = 0; j < route.length - 1; j++) {
        const c = route[j],
          d = route[j + 1];
        if (upright === (c.x === d.x)) {
          const apart = upright ? Math.abs(a.x - c.x) : Math.abs(a.y - c.y);
          const shared = upright
            ? between(a.y, b.y, c.y, d.y)
            : between(a.x, b.x, c.x, d.x);
          // A shorter overlap is progress, even if one move cannot end it.
          if (apart < 7 && shared > 12)
            overlaps += 1 + Math.min(shared, 400) / 400;
        } else if (
          upright
            ? between(a.x, a.x, c.x, d.x) >= 0 &&
              between(c.y, c.y, a.y, b.y) >= 0
            : between(a.y, a.y, c.y, d.y) >= 0 &&
              between(c.x, c.x, a.x, b.x) >= 0
        )
          crossings++;
      }
  }
  return { overlaps, crossings };
}
const LANES = [14, -14, 28, -28, 42, -42, 56, -56];
const laneCost = ({ overlaps, crossings }, path, boxes) =>
  overlaps * 1000 + crossings * 40 + countHits(path, boxes, 6) * 5000;
/**
 * The route with stretch `i` moved sideways, or null when an end would no
 * longer leave or arrive the way it did, with room for the arrow.
 */
function moveStretch(points, i, shift) {
  const axis = points[i].x === points[i + 1].x ? "x" : "y",
    path = points.map((p) => ({ ...p }));
  path[i][axis] += shift;
  path[i + 1][axis] += shift;
  const keeps = (p, q, r) => {
    const was = q[axis] - p[axis],
      is = r[axis] - p[axis];
    return (
      Math.sign(was) === Math.sign(is) &&
      Math.abs(is) >= Math.min(18, Math.abs(was))
    );
  };
  if (i === 1 && !keeps(points[0], points[1], path[1])) return null;
  if (
    i === points.length - 3 &&
    !keeps(points.at(-1), points.at(-2), path.at(-2))
  )
    return null;
  return path;
}
/**
 * Lines that would run on top of each other move apart, one stretch at a
 * time. A move never crosses a card and prefers fewer crossings. `held` keeps
 * the stretch after the start, or before the end, where it is.
 */
export function separateLane(points, previous, boxes = [], held = null) {
  if (points.length < 4 || !previous.length) return points;
  const current = congestion(points, previous);
  if (!current.overlaps && !current.crossings) return points;
  let best = points;
  const first = held === "start" ? 2 : 1,
    last = best.length - (held === "end" ? 4 : 3);
  for (let i = first; i <= last; i++) {
    // Only the moved stretch and its two neighbours can cost something else.
    const cost = (path) => {
      const part = path.slice(i - 1, i + 3);
      return laneCost(congestion(part, previous), part, boxes);
    };
    let score = cost(best),
      chosen = null;
    for (const shift of LANES) {
      const path = moveStretch(best, i, shift);
      if (!path) continue;
      const value = cost(path) + Math.abs(shift);
      if (value < score) {
        score = value;
        chosen = path;
      }
    }
    if (chosen) best = chosen;
  }
  return simplify(best);
}
/**
 * A stem on top of another line moves as a whole, so its branches still part
 * at one place. `branches` hold each route, the lines around it and the cards
 * it must miss. Returns the new routes, or null when staying is best.
 */
function separateStem(branches, fromStart) {
  const turning = branches.filter(({ points }) => points.length > 3);
  const cost = (routes) =>
    routes.reduce(
      (sum, path, k) =>
        sum +
        laneCost(congestion(path, turning[k].others), path, turning[k].boxes),
      0,
    );
  const now = turning.map(({ points }) => points);
  if (!now.some((path, k) => congestion(path, turning[k].others).overlaps))
    return null;
  let score = cost(now),
    chosen = null;
  for (const shift of LANES) {
    const moved = now.map((path) =>
      moveStretch(path, fromStart ? 1 : path.length - 3, shift),
    );
    if (moved.includes(null)) continue;
    const value = cost(moved) + Math.abs(shift);
    if (value < score) {
      score = value;
      chosen = moved;
    }
  }
  return (
    chosen && new Map(turning.map(({ item }, k) => [item, simplify(chosen[k])]))
  );
}
const HOP = 6;
/** Radius of the rounded corner at a point of the route. */
function cornerRadius(points, i, radius) {
  const p = points[i],
    a = points[i - 1],
    b = points[i + 1];
  return a && b
    ? Math.min(
        radius,
        Math.hypot(p.x - a.x, p.y - a.y) / 2,
        Math.hypot(b.x - p.x, b.y - p.y) / 2,
      )
    : 0;
}
/** Whether a hop fits on stretch `i` of a route at this coordinate. */
function hopFits(points, i, at, axis, radius) {
  const a = points[i],
    b = points[i + 1],
    first = a[axis] <= b[axis] ? i : i + 1,
    last = first === i ? i + 1 : i;
  return (
    at - HOP >= points[first][axis] + cornerRadius(points, first, radius) &&
    at + HOP <= points[last][axis] - cornerRadius(points, last, radius)
  );
}
/**
 * Every true crossing gets exactly one hop, whichever line was drawn first:
 * the horizontal line hops, or the vertical one where a corner leaves the
 * horizontal no room. Lines that only touch or share a stem never hop.
 */
export function connectorPath(points, others, radius = 9) {
  if (points.length < 2) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i],
      end = points[i + 1],
      length = Math.hypot(end.x - start.x, end.y - start.y);
    if (!length) continue;
    const flat = start.y === end.y,
      upright = start.x === end.x,
      along = flat ? "x" : "y",
      across = flat ? "y" : "x",
      endR = cornerRadius(points, i + 1, radius),
      crossings = [];
    if (flat || upright)
      for (const route of others)
        for (let j = 0; j < route.length - 1; j++) {
          const a = route[j],
            b = route[j + 1];
          if (a[along] !== b[along]) continue;
          const at = a[along];
          if (
            start[across] <= Math.min(a[across], b[across]) + 1 ||
            start[across] >= Math.max(a[across], b[across]) - 1 ||
            !hopFits(points, i, at, along, radius) ||
            (upright && hopFits(route, j, start.x, "x", radius))
          )
            continue;
          crossings.push(at);
        }
    const direction = Math.sign(end[along] - start[along]);
    crossings.sort((a, b) => (a - b) * direction);
    // Crossings too close for two hops share a wider one.
    const hops = [];
    for (const at of crossings) {
      const last = hops.at(-1);
      if (last && Math.abs(at - last[1]) < HOP * 2 + 3) last[1] = at;
      else hops.push([at, at]);
    }
    const point = (t, side) => (flat ? `${t} ${side}` : `${side} ${t}`);
    for (const [first, last] of hops)
      d += ` L ${point(first - direction * HOP, start[across])} Q ${point((first + last) / 2, start[across] - 11)} ${point(last + direction * HOP, start[across])}`;
    const t = endR / length;
    d += ` L ${end.x + (start.x - end.x) * t} ${end.y + (start.y - end.y) * t}`;
    const next = points[i + 2];
    if (next) {
      const nextLength = Math.hypot(next.x - end.x, next.y - end.y);
      if (nextLength)
        d += ` Q ${end.x} ${end.y} ${end.x + ((next.x - end.x) * endR) / nextLength} ${end.y + ((next.y - end.y) * endR) / nextLength}`;
    }
  }
  return d;
}
