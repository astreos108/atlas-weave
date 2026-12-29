import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOperations, expandedSource } from "../src/bridge-operations.js";
import {
  boardChanges,
  rebaseOperations,
} from "../src/domain/concurrent-edits.js";
import { overlaps } from "../src/domain/auto-placement.js";
import { parse, serialize } from "../src/model.js";

const add = (id, label = id) => ({ type: "add_node", node: { id, label } });
const link = (from, to, label = "") => ({
  type: "add_edge",
  edge: { from, to, label },
});
const board = (operations, source = "flowchart LR") =>
  applyOperations(source, operations);
const all = (model) => model.nodes.map((n) => n.id);
const start = board([
  add("a"),
  add("b"),
  add("c"),
  link("a", "b"),
  link("b", "c"),
  link("a", "c"),
]);
const late = (person, operations) => {
  const now = board(person, start);
  return parse(
    applyOperations(
      now,
      rebaseOperations(parse(start), parse(now), operations),
    ),
  );
};

test("a late edit joins changes to other shapes and other fields", () => {
  const model = late(
    [
      { type: "update_node", id: "a", changes: { label: "Person" } },
      { type: "move_nodes", ids: ["b"], dx: 40, dy: 0 },
      add("mine"),
    ],
    [
      { type: "update_node", id: "b", changes: { label: "Assistant" } },
      add("theirs"),
      link("c", "theirs"),
    ],
  );
  const label = (id) => model.nodes.find((n) => n.id === id).label;
  assert.equal(label("a"), "Person");
  assert.equal(label("b"), "Assistant");
  assert.deepEqual(all(model).sort(), ["a", "b", "c", "mine", "theirs"]);
  assert.deepEqual(overlaps(model, all(model)), []);
});

test("a late edit to something the person changed is refused", () => {
  const relabel = {
    type: "update_node",
    id: "a",
    changes: { label: "Person" },
  };
  for (const [person, operation] of [
    [relabel, { type: "update_node", id: "a", changes: { label: "No" } }],
    [relabel, { type: "remove_node", id: "a" }],
    [
      { type: "remove_node", id: "c" },
      { type: "update_node", id: "c", changes: { label: "No" } },
    ],
    [{ type: "remove_node", id: "c" }, link("a", "c", "again")],
    [
      { type: "move_nodes", ids: ["b"], dx: 40, dy: 0 },
      { type: "arrange", ids: ["a", "b"], mode: "left" },
    ],
    [
      { type: "update_edge", index: 1, changes: { label: "Person" } },
      { type: "remove_edge", index: 1 },
    ],
    [add("same"), add("same")],
  ])
    assert.throws(() => late([person], [operation]), /Revision conflict/);
  // Removing a shape would also remove the connection the person just drew.
  assert.throws(
    () => late([add("d"), link("d", "a")], [{ type: "remove_node", id: "a" }]),
    /Revision conflict/,
  );
});

test("connection numbers follow the connection, not the position", () => {
  const model = late(
    [{ type: "remove_edge", index: 0 }],
    [
      { type: "remove_edge", index: 1 },
      { type: "update_edge", index: 1, changes: { label: "kept" } },
    ],
  );
  assert.deepEqual(
    model.edges.map(({ from, to, label }) => [from, to, label]),
    [["a", "c", "kept"]],
  );
});

test("changes name what an assistant needs to look at", () => {
  const after = board(
    [
      { type: "update_node", id: "a", changes: { label: "New" } },
      { type: "remove_node", id: "c" },
      { type: "update_edge", index: 0, changes: { label: "because" } },
      add("d"),
      link("b", "d"),
    ],
    start,
  );
  assert.deepEqual(boardChanges(parse(start), parse(after)), {
    added: ["d"],
    removed: ["c"],
    updated: { a: ["label"] },
    connectionsAdded: [{ from: "b", to: "d", label: "" }],
    connectionsRemoved: [
      { from: "b", to: "c", label: "" },
      { from: "a", to: "c", label: "" },
    ],
    connectionsUpdated: [{ from: "a", to: "b", label: "because" }],
  });
});

test("shapes without a position get free space and move nothing", () => {
  for (const direction of ["LR", "RL", "TD", "BT"]) {
    let source = `flowchart ${direction}`;
    const steps = [
      [add("root")],
      [add("a"), add("b"), link("root", "a"), link("root", "b")],
      [add("deep", "A label that is long enough to need three lines of text")],
      [link("a", "deep"), add("cause"), link("cause", "root")],
      [add("x"), add("y"), link("x", "y"), link("y", "x")],
      [add("z"), { type: "create_frame", id: "group", ids: ["z", "x"] }],
      [add("more"), link("root", "more")],
    ];
    for (const operations of steps) {
      const before = parse(source);
      source = board(operations, source);
      const model = parse(source);
      assert.deepEqual(overlaps(model, all(model)), []);
      for (const n of before.nodes)
        assert.deepEqual(
          model.nodes.find((m) => m.id === n.id).position,
          n.position,
        );
    }
    const at = (id) => parse(source).nodes.find((n) => n.id === id).position;
    const [axis, sign] = {
      LR: ["x", 1],
      RL: ["x", -1],
      TD: ["y", 1],
      BT: ["y", -1],
    }[direction];
    assert.ok((at("a")[axis] - at("root")[axis]) * sign > 0);
    assert.ok((at("cause")[axis] - at("root")[axis]) * sign < 0);
  }
});

test("a second branch does not cover the first", () => {
  let source = start;
  for (let i = 0; i < 3; i++)
    source = expandedSource(source, {
      parentId: "a",
      branches: [{ label: `One ${i}`, children: [{ label: "Child" }] }],
    });
  const model = parse(source);
  assert.deepEqual(overlaps(model, all(model)), []);
});

test("Mermaid still arranges a board nobody has placed", () => {
  const plain = 'flowchart LR\n  a["A"]\n  b["B"]\n  a --> b';
  const model = parse(board([add("c")], plain));
  assert.ok(model.nodes.every((n) => !n.position));
  assert.equal(parse(serialize(model)).nodes.length, 3);
});
