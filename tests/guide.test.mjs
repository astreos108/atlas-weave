import test from "node:test";
import assert from "node:assert/strict";
import { stepsShown } from "../src/board/guide.js";

const node = (id, x = 0, label = id) => ({ id, label, position: { x, y: 0 } });
const board = (nodes, edges = []) => ({ nodes, edges });
const one = board([node("a")]);

test("each guide step follows from what changed on the board", () => {
  assert.deepEqual(stepsShown(board([]), one), ["add"]);
  assert.deepEqual(stepsShown(one, board([node("a", 40)])), ["move"]);
  assert.deepEqual(stepsShown(one, board([node("a", 0, "New")])), ["edit"]);
  assert.deepEqual(
    stepsShown(one, board([node("a"), node("b")], [{ from: "a", to: "b" }])),
    ["add", "connect"],
  );
});
test("side effects and removals complete no guide step", () => {
  const two = board([node("a"), node("b")], [{ from: "a", to: "b" }]);
  assert.deepEqual(stepsShown(two, one), []);
  assert.deepEqual(
    stepsShown(one, board([node("a", 0, "First")]), { fresh: true }),
    [],
    "the first text of a new shape belongs to adding it",
  );
  assert.deepEqual(
    stepsShown(one, board([node("a", 9), node("b")])),
    ["add"],
    "a shape pushed aside was not moved by hand",
  );
  assert.deepEqual(stepsShown(null, one), []);
});
