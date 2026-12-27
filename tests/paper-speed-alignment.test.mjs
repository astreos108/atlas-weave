import test from "node:test";
import assert from "node:assert/strict";
import { alignMove } from "../src/alignment.js";
const box = { x: 0, y: 0, width: 100, height: 50 };
test("remote rows cannot attract a local card", () => {
  const result = alignMove(box, [{ ...box, x: 1, y: 3000 }]);
  assert.equal(result.x, 0);
  assert.equal(result.guides.length, 0);
});
test("every aligned peer contributes feedback", () => {
  const result = alignMove(box, [
    { ...box, x: 1, y: 100 },
    { ...box, x: 1, y: 200 },
  ]);
  assert.equal(result.x, 1);
  assert.ok(result.guides.filter((g) => g.axis === "x").length >= 2);
});
test("alignment consumes a generator consistently across both axes", () => {
  function* peers() {
    yield { ...box, x: 1, y: 2 };
  }
  const result = alignMove(box, peers());
  assert.equal(result.x, 1);
  assert.equal(result.y, 2);
});
test("extending a row repeats its existing gap", () => {
  const result = alignMove({ ...box, x: 302 }, [
    { ...box, x: 0 },
    { ...box, x: 150 },
  ]);
  assert.equal(result.x, -2);
  assert.equal(result.guides.filter((g) => g.kind === "spacing").length, 2);
});
