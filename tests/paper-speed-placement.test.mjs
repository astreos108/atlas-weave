import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateOffset } from "../src/thought-placement.js";
import { resizeBox } from "../src/domain/resize-box.js";
const node = (x, y) => ({
  position: { x, y },
  size: { width: 120, height: 60 },
});
test("duplication follows the previous offset when free and finds space when blocked", () => {
  const a = node(0, 0),
    b = node(140, 0);
  assert.deepEqual(duplicateOffset([b], [a, b], true, { x: 140, y: 0 }), {
    x: 140,
    y: 0,
  });
  const c = node(280, 0);
  assert.notDeepEqual(duplicateOffset([b], [a, b, c], true, { x: 140, y: 0 }), {
    x: 140,
    y: 0,
  });
});
test("symmetric side and corner resize keep the center while moving both edges", () => {
  const box = { x: 100, y: 80, width: 120, height: 60 };
  const side = resizeBox(
    box,
    "e",
    { x: 20, y: 10 },
    { snap: false, symmetric: true },
  );
  assert.equal(side.x, 100);
  assert.equal(side.width, 160);
  assert.equal(side.height, 60);
  const corner = resizeBox(
    box,
    "nw",
    { x: -10, y: -20 },
    { snap: false, symmetric: true },
  );
  assert.equal(corner.x, 100);
  assert.equal(corner.y, 80);
  assert.equal(corner.width, 140);
  assert.equal(corner.height, 100);
});

test("a shape crossing a frame boundary is not implicitly captured", async () => {
  const { frameOwners } = await import("../src/domain/board-actions.js");
  const frame = {
    id: "f",
    shape: "frame",
    members: [],
    position: { x: 0, y: 0 },
    size: { width: 200, height: 200 },
  };
  const partial = {
    id: "a",
    shape: "rect",
    position: { x: 90, y: 0 },
    size: { width: 100, height: 40 },
  };
  const contained = {
    id: "b",
    shape: "rect",
    position: { x: 0, y: 0 },
    size: { width: 100, height: 40 },
  };
  const owners = frameOwners({ nodes: [frame, partial, contained] });
  assert.equal(owners.has("a"), false);
  assert.equal(owners.get("b").id, "f");
});
