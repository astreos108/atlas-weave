import test from "node:test";
import assert from "node:assert/strict";
import { parse, serialize } from "../src/model.js";
import { importedSizes, spreadApart } from "../src/import-layout.js";
import { matchSizes, reverseConnector } from "../src/domain/board-actions.js";
import {
  nearestAlong,
  placeLabel,
  pointAlong,
} from "../src/connector-labels.js";
import { planConnectors } from "../src/connector-projection.js";
import { avoidObstacles, countHits } from "../src/smart-routing.js";

const measure = (text) => text.length * 8;
const box = (id, x, y, extra = {}) => ({
  id,
  shape: "rect",
  x,
  y,
  width: 160,
  height: 80,
  ...extra,
});
const nodes = (...list) => new Map(list.map((n) => [n.id, n]));

test("every Mermaid line break spelling becomes a line and round-trips", () => {
  const model = parse(
    'flowchart LR\n  a["one<br>two<br/>three<br />four"] -->|"x<br/>y"| b["B"]',
  );
  assert.equal(model.nodes[0].label, "one\ntwo\nthree\nfour");
  assert.equal(model.edges[0].label, "x\ny");
  const again = parse(serialize(model));
  assert.equal(again.nodes[0].label, model.nodes[0].label);
  assert.equal(again.edges[0].label, "x\ny");
});
test("imported cards share a width and keep explicit sizes", () => {
  const sizes = importedSizes(
    [
      { id: "a", shape: "rect", label: "short" },
      { id: "b", shape: "rect", label: "a much longer thought ".repeat(6) },
      { id: "c", shape: "rect", label: "x", size: { width: 90, height: 50 } },
    ],
    measure,
  );
  assert.equal(sizes.get("a").width, sizes.get("b").width);
  assert.ok(sizes.get("b").width <= 280);
  assert.ok(sizes.get("b").height > sizes.get("a").height);
  assert.deepEqual(sizes.get("c"), { width: 90, height: 50 });
});
test("spreading clears overlaps and leaves roomy boards alone", () => {
  assert.equal(spreadApart([box("a", 0, 0), box("b", 400, 0)]), 1);
  const factor = spreadApart([box("a", 0, 0), box("b", 100, 0)]);
  assert.ok(100 * factor >= 200);
});
test("a label's saved place survives a round trip, reversal and old boards", () => {
  const model = parse("flowchart LR\n  a -->|why| b");
  Object.assign(model.edges[0], {
    labelAt: 0.25,
    labelOffset: { x: 4, y: 12 },
  });
  const again = parse(serialize(model));
  assert.equal(again.edges[0].labelAt, 0.25);
  reverseConnector(again.edges[0]);
  assert.equal(again.edges[0].labelAt, 0.75);
  const points = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ];
  assert.deepEqual(pointAlong(points, 0.75), { x: 100, y: 50 });
  assert.equal(nearestAlong(points, { x: 120, y: 50 }).at, 0.75);
});
test("a label on a shared stem sits on its own branch", () => {
  const own = [
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 50, y: 200 },
    { x: 300, y: 200 },
  ];
  const sibling = [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
  ];
  const at = placeLabel(
    own,
    { width: 40, height: 20 },
    { cards: [], labels: [], lines: [], siblings: [sibling] },
  );
  assert.ok(at.y > 3);
});
test("a line straight through an aligned card goes around it", () => {
  const line = [
    { x: 0, y: 0 },
    { x: 600, y: 0 },
  ];
  const card = box("c", 300, 0);
  const route = avoidObstacles(line, [card]);
  assert.equal(countHits(route, [card]), 0);
  assert.deepEqual([route[0], route.at(-1)], line);
});
test("planning keeps chosen sides, ratios and bends", () => {
  const board = nodes(box("a", 0, 0), box("b", 500, 0));
  const edge = {
    from: "a",
    to: "b",
    label: "",
    routing: "auto",
    fromSide: "top",
    fromRatio: 0.5,
    toSide: "bottom",
    toRatio: -0.5,
  };
  const before = structuredClone(edge);
  const [item] = planConnectors([edge], board);
  assert.equal(item.edge.fromSide, "top");
  assert.equal(item.edge.fromRatio, 0.5);
  assert.equal(item.edge.toSide, "bottom");
  assert.equal(item.edge.toRatio, -0.5);
  assert.deepEqual(edge, before, "routing is never written to the saved edge");
  const bent = {
    from: "a",
    to: "b",
    label: "",
    routing: "orthogonal",
    waypoints: [
      { x: 150, y: 120 },
      { x: 350, y: 120 },
    ],
  };
  const [manual] = planConnectors([bent], board);
  for (const p of bent.waypoints)
    assert.ok(manual.points.some((q) => q.x === p.x && q.y === p.y));
});
test("same size uses the middle width and never hides text", () => {
  const model = {
    nodes: [100, 200, 600].map((width, i) => ({
      id: String(i),
      shape: "rect",
      label: "x",
      size: { width, height: 80 },
      position: { x: 0, y: i * 200 },
    })),
  };
  const heights = [80, 140, 100];
  matchSizes(model, ["0", "1", "2"], (n) => heights[n.id], { height: true });
  for (const n of model.nodes)
    assert.deepEqual(n.size, { width: 200, height: 140 });
});
/** Longest stretch two routes share, when neither is a branch of the other. */
const onTop = (p, q) => {
  let longest = 0;
  for (let i = 1; i < p.length; i++)
    for (let j = 1; j < q.length; j++)
      for (const [axis, across] of [
        ["x", "y"],
        ["y", "x"],
      ]) {
        const [a, b, c, d] = [p[i - 1], p[i], q[j - 1], q[j]];
        if (a[across] !== b[across] || c[across] !== d[across]) continue;
        if (Math.abs(a[across] - c[across]) >= 4) continue;
        longest = Math.max(
          longest,
          Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis])) -
            Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis])),
        );
      }
  return longest;
};
const separated = (list, pairs) => {
  const board = nodes(...list);
  const plan = planConnectors(
    pairs.map(([from, to]) => ({ from, to, label: "", routing: "auto" })),
    board,
  );
  for (const [i, p] of plan.entries()) {
    const others = list.filter(
      (n) => n.id !== p.edge.from && n.id !== p.edge.to,
    );
    assert.equal(countHits(p.points, others, 1), 0, "clear of other cards");
    for (const q of plan.slice(0, i))
      if (!p.stem || p.stem !== q.stem)
        assert.ok(
          onTop(p.points, q.points) <= 20,
          `${p.edge.from}-${p.edge.to} runs on ${q.edge.from}-${q.edge.to}`,
        );
  }
};
/** Cards a to i on a three by three grid; `pairs` like "ab" connect a to b. */
const grid = (ids, pairs) =>
  separated(
    [...ids].map((id) => {
      const at = "abcdefghi".indexOf(id);
      return box(id, (at % 3) * 380, Math.floor(at / 3) * 220);
    }),
    pairs.split(" ").map((pair) => [...pair]),
  );
test("a line planned early still moves off one that came later", () =>
  grid("abcdfghi", "ca bg"));
test("the branches of a stem keep off lines that are not part of it", () => {
  grid("abcghi", "bi ai gc");
  grid("abcdefghi", "ge fd fh");
});
test("two stems never run on top of each other", () =>
  grid("abcdefghi", "fe ce bf bc"));
