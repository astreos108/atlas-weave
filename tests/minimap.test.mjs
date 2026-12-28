import test from "node:test";
import assert from "node:assert/strict";
import {
  mapProjection,
  needsMinimap,
  viewOnMap,
} from "../src/board/minimap.js";

const view = { width: 1000, height: 600 },
  size = { width: 184, height: 118 };

test("the map is needed only when the board cannot fit the view", () => {
  const bounds = { x: 0, y: 0, width: 1200, height: 400 };
  assert.equal(needsMinimap(bounds, 1, view), true);
  assert.equal(needsMinimap(bounds, 0.5, view), false);
  assert.equal(needsMinimap(bounds, 1, { width: 400, height: 600 }), false);
});

test("the board is centered on the map with room around it", () => {
  const bounds = { x: -500, y: 200, width: 2000, height: 400 },
    map = mapProjection(bounds, size);
  assert.equal(map.x + bounds.x * map.scale, 8);
  assert.equal(map.x + (bounds.x + bounds.width) * map.scale, 176);
  assert.equal(
    Math.round(map.y + (bounds.y + bounds.height / 2) * map.scale),
    59,
  );
});

test("the frame covers what is visible and stops at the map's edge", () => {
  const map = { scale: 0.05, x: 10, y: 10 };
  assert.deepEqual(
    viewOnMap(map, { zoom: 2, pan: { x: -200, y: -400 }, view, size }),
    { x: 15, y: 20, width: 25, height: 15 },
  );
  const away = viewOnMap(map, { zoom: 1, pan: { x: 9000, y: 0 }, view, size });
  assert.deepEqual([away.x, away.width], [1, 0]);
});
