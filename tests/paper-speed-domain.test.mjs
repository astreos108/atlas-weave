import test from "node:test";
import assert from "node:assert/strict";
import {
  convertShape,
  insertOnConnection,
  separateThoughts,
  splitThoughts,
  tidyBranch,
} from "../src/domain/branches.js";
import { summarizeChange } from "../src/domain/change-summary.js";
import { parse, serialize, nextId, textSize } from "../src/model.js";
import { directRoute } from "../src/connector-geometry.js";
import { projectedEdges, tipLength } from "../src/connector-projection.js";
import { alignMove } from "../src/alignment.js";
import { pastedColor } from "../src/clipboard.js";
import { connectionTarget, pickNode } from "../src/board/hit-target.js";
import { neighbourInDirection } from "../src/board/keyboard-navigation.js";
import { createViewportStore } from "../src/viewport-store.js";
import { createFrame } from "../src/domain/board-actions.js";

const card = (id, x, y, extra = {}) => ({
  id,
  label: id,
  shape: "rect",
  fill: "#ffffff",
  stroke: "#cbd5e1",
  position: { x, y },
  size: { width: 160, height: 80 },
  ...extra,
});
const frame = (id, x, y, width, height, members) => ({
  ...card(id, x, y),
  shape: "frame",
  size: { width, height },
  members,
});
const model = (nodes, edges = []) => ({
  direction: "LR",
  nodes,
  edges: edges.map((e) => ({ label: "", ...e })),
});
const at = (m, id) => m.nodes.find((n) => n.id === id);
const boxes = (m) =>
  m.nodes
    .filter((n) => n.shape !== "frame")
    .map((n) => ({ id: n.id, ...n.position, ...n.size }));
function noOverlap(m) {
  const all = boxes(m);
  for (const a of all)
    for (const b of all)
      if (a.id < b.id)
        assert.ok(
          Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
            Math.abs(a.y - b.y) >= (a.height + b.height) / 2,
          `${a.id} overlaps ${b.id}`,
        );
}
const idea = (id) => {
  const { position, ...rest } = card(id, 0, 0);
  void position;
  return rest;
};

test("inserting keeps the label once, the style twice and the direction", () => {
  const m = model(
    [card("past", 0, 0), card("end", 260, 0), card("after", 500, 0)],
    [
      {
        from: "past",
        to: "end",
        label: "then",
        color: "#e65b28",
        dotted: true,
        bidirectional: true,
        waypoints: [{ x: 130, y: 90 }],
        labelOffset: { x: 5, y: 5 },
        routing: "orthogonal",
      },
      { from: "end", to: "after" },
    ],
  );
  insertOnConnection(m, 0, idea("current"));
  assert.deepEqual(
    m.edges.map((e) => [e.from, e.to, e.label]),
    [
      ["past", "current", "then"],
      ["current", "end", ""],
      ["end", "after", ""],
    ],
  );
  for (const e of m.edges.slice(0, 2)) {
    assert.equal(e.color, "#e65b28");
    assert.equal(e.dotted, true);
    assert.equal(e.bidirectional, true);
    assert.equal(e.waypoints, undefined);
    assert.equal(e.labelOffset, undefined);
  }
  noOverlap(m);
  assert.ok(at(m, "after").position.x > 500, "the row made room");
  assert.deepEqual(parse(serialize(m)).edges.length, 3);
});
test("inserting only moves what is in the way, and frames grow with it", () => {
  const m = model(
    [
      frame("f", 150, 0, 560, 200, ["a", "b"]),
      card("a", 0, 0),
      card("b", 240, 0),
      card("far", 240, 600),
    ],
    [{ from: "a", to: "b" }],
  );
  insertOnConnection(m, 0, idea("c"));
  assert.deepEqual(at(m, "far").position, { x: 240, y: 600 });
  assert.deepEqual(at(m, "a").position, { x: 0, y: 0 });
  const f = at(m, "f");
  assert.ok(f.members.includes("c"));
  for (const id of ["a", "b", "c"]) {
    const n = at(m, id);
    assert.ok(
      n.position.x + 80 <= f.position.x + f.size.width / 2 - 39,
      `${id} stays inside`,
    );
  }
  noOverlap(m);
});
test("a growing frame pushes bystanders instead of swallowing them", () => {
  const m = model(
    [
      frame("f", 120, 0, 500, 200, ["a", "b"]),
      card("a", 0, 0),
      card("b", 240, 0),
      card("out", 480, 0),
      card("next", 680, 0),
      card("below", 480, 400),
    ],
    [{ from: "a", to: "b" }],
  );
  insertOnConnection(m, 0, idea("c"));
  noOverlap(m);
  const f = at(m, "f"),
    out = at(m, "out");
  assert.ok(
    out.position.x - 80 >= f.position.x + f.size.width / 2,
    "the bystander is outside",
  );
  assert.deepEqual([...f.members].sort(), ["a", "b", "c"]);
  assert.equal(out.position.y, 0);
  assert.deepEqual(at(m, "below").position, { x: 480, y: 400 });
});
test("inserting refuses self-links and already connected ideas", () => {
  const m = model(
    [card("a", 0, 0), card("b", 400, 0), card("c", 800, 0)],
    [
      { from: "a", to: "a" },
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ],
  );
  assert.throws(() => insertOnConnection(m, 0, idea("x")));
  assert.throws(() => insertOnConnection(m, 1, at(m, "c")));
});
test("a label converts in place and only an unconnected shape converts back", () => {
  const m = model(
    [
      card("t", 10, 20, {
        shape: "text",
        label: "**Bold**",
        link: "Notes/One",
        textSize: 20,
        textAlign: "left",
      }),
      card("b", 400, 0),
    ],
    [],
  );
  convertShape(m, "t", "round", { width: 160, height: 80 });
  const t = at(m, "t");
  assert.deepEqual(
    [t.shape, t.label, t.link, t.textSize, t.textAlign, t.position],
    ["round", "**Bold**", "Notes/One", 20, "left", { x: 10, y: 20 }],
  );
  m.edges.push({ from: "t", to: "b", label: "" });
  assert.throws(() => convertShape(m, "t", "text"));
  assert.deepEqual(at(parse(serialize(m)), "t").shape, "round");
});
test("tidying a branch keeps sides and order and never overlaps", () => {
  const m = model(
    [
      card("root", 0, 0),
      card("a", 200, 40),
      card("b", 210, -30),
      card("a1", 420, 60),
      card("a2", 430, 40),
      card("left", -230, 10),
      card("loose", 2000, 2000),
    ],
    [
      { from: "root", to: "a" },
      { from: "root", to: "b" },
      { from: "a", to: "a1" },
      { from: "a", to: "a2" },
      { from: "root", to: "left" },
      { from: "a1", to: "root" },
    ],
  );
  tidyBranch(m, "root");
  noOverlap(m);
  assert.deepEqual(at(m, "root").position, { x: 0, y: 0 });
  assert.ok(at(m, "left").position.x < 0);
  assert.ok(at(m, "b").position.y < at(m, "a").position.y, "order kept");
  assert.equal(at(m, "a1").position.x, at(m, "a2").position.x);
  assert.deepEqual(at(m, "loose").position, { x: 2000, y: 2000 });
  assert.throws(() => tidyBranch(m, "loose"));
});
test("splitting is optional, keeps every word and leaves formulas whole", () => {
  const m = model([card("a", 0, 0, { label: "one\n\n**two**\nthree" })]);
  assert.deepEqual(separateThoughts(at(m, "a")), ["one", "**two**", "three"]);
  splitThoughts(m, "a", nextId);
  assert.deepEqual(
    m.nodes.map((n) => n.label),
    ["one", "**two**", "three"],
  );
  noOverlap(m);
  assert.deepEqual(
    separateThoughts(card("x", 0, 0, { label: "a\n$$b$$" })),
    [],
  );
  assert.deepEqual(separateThoughts(card("x", 0, 0, { label: "single" })), []);
});
test("changes are described by what the person did", () => {
  const before = model([
    frame("f", 0, 0, 400, 300, ["a"]),
    card("a", 0, 0),
    card("b", 600, 0),
  ]);
  const say = (edit) => {
    const after = structuredClone(before);
    edit(after);
    return summarizeChange(before, after);
  };
  assert.deepEqual(
    say((m) => {
      at(m, "f").position = { x: 50, y: 0 };
      at(m, "a").position = { x: 50, y: 0 };
    }),
    { text: "moved “f”", ids: ["f"], edge: null },
  );
  assert.equal(say((m) => (at(m, "a").label = "z")).text, "edited “a”");
  assert.equal(say((m) => m.nodes.push(card("n", 0, 0))).text, "added “n”");
  assert.equal(say((m) => m.nodes.pop()).text, "deleted “b”");
  assert.equal(
    say((m) => m.edges.push({ from: "a", to: "b", label: "" })).edge,
    0,
  );
  assert.equal(summarizeChange(null, before).ids.length, 0);
});
test("text sizing and size limits survive the saved format", () => {
  for (const sizing of ["fit", "fixed"]) {
    const m = model([card("a", 0, 0, { sizing })]);
    assert.equal(at(parse(serialize(m)), "a").sizing, sizing);
  }
  assert.equal(
    at(parse(serialize(model([card("a", 0, 0)]))), "a").sizing,
    undefined,
  );
  assert.deepEqual(
    [300, 2, 17.6, "x"].map((v) => textSize(v)),
    [48, 10, 18, 16],
  );
});
test("facing neighbours get one line; manual ports and offsets keep theirs", () => {
  const a = { x: 0, y: 0, width: 160, height: 80, shape: "rect" };
  const b = { ...a, x: 320, y: 30 };
  const edge = { routing: "auto", fromSide: "right" };
  assert.equal(directRoute(a, b, edge).points.length, 2);
  assert.equal(directRoute(a, { ...b, y: 200 }, edge), null);
  assert.equal(directRoute(a, b, { ...edge, fromSide: "top" }), null);
  assert.equal(directRoute(a, b, { ...edge, fromRatio: -0.8 }), null);
  assert.equal(directRoute(a, { ...b, x: 100 }, edge), null, "overlapping");
});
test("only a same-style fan-out shares a stem; labels sit on its branches", () => {
  const nodes = new Map(
    [card("a", 0, 0), card("b", 400, -200), card("c", 400, 200)].map((n) => [
      n.id,
      { ...n, ...n.position, ...n.size },
    ]),
  );
  const edges = (extra = {}) => [
    {
      from: "a",
      to: "b",
      label: "",
      routing: "auto",
      fromSide: "right",
      toSide: "left",
    },
    {
      from: "a",
      to: "c",
      label: "",
      routing: "auto",
      fromSide: "right",
      toSide: "left",
      ...extra,
    },
  ];
  const stems = (list) => projectedEdges(list, nodes).map((e) => !!e._stem);
  assert.deepEqual(stems(edges()), [true, true]);
  assert.deepEqual(stems(edges({ label: "why" })), [true, true]);
  for (const extra of [
    { color: "#e65b28" },
    { dotted: true },
    { bidirectional: true },
    { fromRatio: 0.4 },
    { waypoints: [{ x: 200, y: 0 }] },
  ])
    assert.deepEqual(
      stems(edges(extra)),
      [false, false],
      JSON.stringify(extra),
    );
});
test("arrow tips shrink with the run but stay readable", () => {
  const line = (length) => [
    { x: 0, y: 0 },
    { x: length, y: 0 },
  ];
  assert.equal(tipLength(line(200)), 14);
  assert.ok(tipLength(line(30), true) < 14);
  assert.equal(tipLength(line(4), true), 5);
});
test("the active group outranks distant or unrelated peers", () => {
  const box = { x: 3, y: 0, width: 160, height: 80 };
  const near = { id: "n", x: 0, y: 200, width: 160, height: 80, rank: 0 };
  const other = { id: "o", x: 4, y: 160, width: 160, height: 80, rank: 1 };
  assert.equal(alignMove(box, [near, other]).x, -3);
  assert.equal(alignMove(box, [{ ...near, rank: 1 }, other]).x, 1);
});
test("pasted colors keep what the source looked like", () => {
  for (const [value, expected] of [
    ["#fff", "#ffffff"],
    ["white", "#ffffff"],
    ["rgb(255, 0, 16)", "#ff0010"],
    ["rgba(0,0,0,0)", "#empty"],
    ["transparent", "#empty"],
    ["none", "#empty"],
    ["", "#fallback"],
    ["url(#x)", "#fallback"],
    ["#A1B2C3FF", "#a1b2c3"],
  ])
    assert.equal(pastedColor(value, "#fallback", "#empty"), expected, value);
});
test("small things win over frames; connections find the nearest idea", () => {
  const nodes = new Map(
    [
      frame("f", 0, 0, 800, 600, ["t"]),
      card("t", 0, 0, { shape: "text", size: { width: 40, height: 16 } }),
      card("c", 200, 0),
    ].map((n) => [n.id, { ...n, ...n.position, ...n.size }]),
  );
  assert.equal(pickNode(nodes, { x: 25, y: 0 }, 1, "f"), "t");
  assert.equal(pickNode(nodes, { x: 60, y: 0 }, 1, "f"), "f");
  assert.equal(pickNode(nodes, { x: 40, y: 0 }, 0.25, "f"), "t");
  assert.equal(
    connectionTarget(nodes, { x: 95, y: 0 }, 1, { exclude: "t" }),
    "c",
  );
  assert.equal(connectionTarget(nodes, { x: 0, y: 200 }, 1), null, "interior");
  assert.equal(connectionTarget(nodes, { x: 0, y: 295 }, 1), "f", "border");
});
test("arrows follow connections before distance", () => {
  const nodes = [
    card("a", 0, 0),
    card("near", 200, 0),
    card("child", 400, 90),
  ].map((n) => ({ ...n, ...n.position, ...n.size }));
  const edges = [{ from: "a", to: "child" }];
  assert.equal(neighbourInDirection(nodes, edges, "a", "right"), "child");
  assert.equal(neighbourInDirection(nodes, [], "a", "right"), "near");
  assert.equal(neighbourInDirection(nodes, [], "a", "left"), null);
  assert.equal(neighbourInDirection(nodes, [], null, "right"), "a");
});
test("viewports are remembered per board, follow renames and stay bounded", () => {
  let stored = null;
  const store = createViewportStore({
    loadLocalStorage: () => stored,
    saveLocalStorage: (_, value) => (stored = value),
  });
  const view = { zoom: 1.5, pan: { x: 1, y: 2 } };
  store.set("a.board", view);
  store.rename("a.board", "b.board");
  assert.deepEqual(store.get("b.board"), { viewport: view });
  assert.equal(store.get("a.board"), undefined);
  for (let i = 0; i < 250; i++) store.set(`${i}.board`, view);
  assert.equal(stored.length, 200);
  assert.equal(createViewportStore({}).get("x"), undefined);
});
test("nested frames survive saving, cycles are refused, old boards still open", () => {
  const m = model([
    frame("inner", 0, 0, 300, 240, ["a"]),
    card("a", 0, 0),
    card("b", 400, 0),
  ]);
  createFrame(m, { id: "outer", ids: ["inner", "b"] });
  const saved = parse(serialize(m));
  assert.deepEqual([...at(saved, "outer").members].sort(), ["b", "inner"]);
  assert.deepEqual(at(saved, "inner").members, ["a"]);
  const outer = at(saved, "outer"),
    inner = at(saved, "inner");
  assert.ok(
    outer.position.y - outer.size.height / 2 + 36 <=
      inner.position.y - inner.size.height / 2,
    "the inner title has room",
  );
  at(m, "inner").members.push("outer");
  assert.equal(parse(serialize(m)), null, "a cycle is not a board");
});
