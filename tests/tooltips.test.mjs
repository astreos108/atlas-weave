import test from "node:test";
import assert from "node:assert/strict";
import { tooltipText } from "../src/board/tooltips.js";

test("toolbar tips spell out the shortcut", () => {
  assert.equal(tooltipText("Zoom in"), "Zoom in");
  assert.equal(tooltipText("Select (V)"), "Select: V");
  assert.equal(tooltipText("Bold (⌘B)"), "Bold: ⌘ + B");
  assert.equal(tooltipText("Copy as PNG (⌘⇧C)"), "Copy as PNG: ⌘ + ⇧ + C");
  assert.equal(tooltipText("Tidy branch (Shift+T)"), "Tidy branch: ⇧ + T");
  assert.equal(
    tooltipText("Frame selection", { key: "⇧." }),
    "Frame selection: ⇧ + .",
  );
});
test("tips name the keys other keyboards have", () => {
  assert.equal(
    tooltipText("Copy as PNG (⌘⇧C)", { mac: false }),
    "Copy as PNG: Ctrl + Shift + C",
  );
});
