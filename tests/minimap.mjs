// The map shows up when the board outgrows the view, and moves the view.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { browserOptions } from "./runtime.mjs";
import { serialize } from "../src/model.js";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
const COLORS = [
  { fill: "#f7f4ed", stroke: "#e65b28" },
  { fill: "#ffffff", stroke: "#b8b7b1" },
  { fill: "#dbeafe", stroke: "#93c5fd" },
];
const nodes = Array.from({ length: 24 }, (_, i) => ({
  id: `n${i}`,
  label: `Idea ${i}`,
  shape: i === 9 ? "diamond" : i === 14 ? "text" : "rect",
  ...COLORS[i % 3],
  position: { x: (i % 6) * 260, y: Math.floor(i / 6) * 200 },
  size: { width: 160, height: 80 },
}));
nodes.push({
  id: "group",
  label: "Group",
  shape: "frame",
  fill: "#ffffff",
  stroke: "#b8b7b1",
  members: ["n0", "n1", "n6", "n7"],
  position: { x: 130, y: 100 },
  size: { width: 480, height: 340 },
});
const source = serialize({
  direction: "LR",
  nodes,
  edges: [{ from: "n0", to: "n1", label: "" }],
});
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(new URL("/session.html", base).href);
  await page.evaluate(async (source) => {
    document.body.innerHTML = '<div id="app"></div>';
    const { mount } = await import("/src/canvas.js");
    window.saves = 0;
    window.mapChoices = [];
    window.board = mount(document.querySelector("#app"), {
      source,
      save: async () => window.saves++,
      onViewport: (viewport) => (window.viewport = viewport),
      setMinimap: (value) => window.mapChoices.push(value),
    });
  }, source);
  await page.locator(".node").first().waitFor();
  await page.waitForTimeout(300);
  const map = page.locator(".atlasweave-minimap"),
    zoomIn = page.locator("[data-action=in]"),
    view = page.locator(".atlasweave-minimap-view");
  const pan = () =>
    page.evaluate(() => {
      const m = new DOMMatrix(
        document.querySelector(".atlasweave-transform").style.transform,
      );
      return { x: m.e, y: m.f, zoom: m.a };
    });
  const node = (index) => page.locator(`[id^="flowchart-n${index}-"]`);
  assert.ok(await map.isHidden(), "a board that fits needs no map");
  assert.ok(await page.locator("[data-action=minimap]").isHidden());
  const resting = await zoomIn.boundingBox();
  for (let i = 0; i < 12; i++) await zoomIn.click();
  await map.waitFor();
  assert.deepEqual(
    await zoomIn.boundingBox(),
    resting,
    "the zoom buttons stay under the pointer when the map opens",
  );
  assert.equal(await page.locator(".atlasweave-minimap-card").count(), 23);
  assert.equal(await page.locator(".atlasweave-minimap-frame").count(), 1);
  assert.equal(await page.locator(".atlasweave-minimap-text").count(), 1);

  // A click outside the frame centers the view there.
  await page.waitForTimeout(300);
  const spot = await page
    .locator(".atlasweave-minimap-shapes > *")
    .nth(1)
    .boundingBox();
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  const shown = await node(0).boundingBox();
  assert.ok(
    Math.abs(shown.x + shown.width / 2 - 600) < 12 &&
      Math.abs(shown.y + shown.height / 2 - 400) < 12,
    `the clicked card is centered: ${JSON.stringify(shown)}`,
  );

  // The map button folds the map away and keeps the choice.
  const fold = page.locator("[data-action=minimap]"),
    beforeFold = await zoomIn.boundingBox();
  assert.equal(await fold.getAttribute("title"), "Hide minimap");
  await fold.click();
  assert.ok(await map.isHidden(), "folded away");
  assert.equal(await fold.getAttribute("aria-label"), "Show minimap");
  assert.equal(await fold.getAttribute("aria-expanded"), "false");
  assert.deepEqual(await zoomIn.boundingBox(), beforeFold);
  await zoomIn.click();
  assert.ok(await map.isHidden(), "zooming does not bring it back");
  await page.locator("[data-action=out]").click();
  await fold.click();
  await map.waitFor();
  assert.deepEqual(await page.evaluate(() => window.mapChoices), [false, true]);
  await page.evaluate(() => window.board.setMinimap(false));
  assert.ok(await map.isHidden(), "follows the setting");
  await page.evaluate(() => window.board.setMinimap(true));
  assert.equal((await page.evaluate(() => window.mapChoices)).length, 2);
  await page.waitForTimeout(300);

  // The frame is dragged from where it is held, without a jump.
  const from = await view.boundingBox(),
    start = await pan();
  const grip = { x: from.x + from.width - 8, y: from.y + from.height - 8 };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  assert.deepEqual(await pan(), start, "holding the frame moves nothing");
  await page.mouse.move(grip.x + 30, grip.y + 20, { steps: 4 });
  await page.mouse.up();
  const moved = await pan();
  assert.ok(moved.x < start.x && moved.y < start.y);
  assert.equal(moved.zoom, start.zoom);
  await page.mouse.move(grip.x, grip.y);
  assert.deepEqual(await pan(), moved, "letting go ends the drag");
  assert.equal(await page.evaluate(() => window.saves), 0, "looking only");

  // The selection is marked, and its toolbar keeps off the map.
  await page.keyboard.press("Control+0");
  await map.waitFor({ state: "hidden" });
  await page.waitForTimeout(300);
  await node(23).click();
  for (let i = 0; i < 12; i++) await zoomIn.click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator(".atlasweave-minimap-selected").count(), 1);
  const box = await map.boundingBox();
  const at = await node(23).boundingBox();
  await page.mouse.move(600, 400);
  await page.mouse.wheel(at.x + 80 - (box.x - 100), at.y - (box.y + 30));
  await page.waitForTimeout(100);
  const bar = await page.locator(".atlasweave-context").boundingBox();
  assert.ok(
    bar.x + bar.width <= box.x || bar.y + bar.height <= box.y,
    `toolbar clear of the map: ${JSON.stringify({ bar, box })}`,
  );

  // The plus buttons of a card beside the map stay underneath it.
  const near = await node(23).boundingBox();
  await page.mouse.move(near.x + near.width / 2, near.y + near.height / 2);
  await page.mouse.wheel(
    near.x + near.width / 2 - (box.x + box.width / 2),
    near.y + near.height - (box.y - 20),
  );
  await page.waitForTimeout(100);
  const covered = await page.evaluate(() => {
    const map = document
      .querySelector(".atlasweave-minimap")
      .getBoundingClientRect();
    return [...document.querySelectorAll(".atlasweave-quick-add")]
      .map((el) => el.getBoundingClientRect())
      .map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))
      .filter(
        (p) =>
          p.x > map.left &&
          p.x < map.right &&
          p.y > map.top &&
          p.y < map.bottom,
      )
      .map(
        (p) =>
          !!document.elementFromPoint(p.x, p.y).closest(".atlasweave-minimap"),
      );
  });
  assert.deepEqual(covered, [true], "the map is on top of a plus button");
  await page.mouse.wheel(
    -(near.x + near.width / 2 - (box.x + box.width / 2)),
    -(near.y + near.height - (box.y - 20)),
  );
  await page.waitForTimeout(100);

  // Moving a card moves it on the map.
  const mark = page.locator(".atlasweave-minimap-selected"),
    before = await mark.boundingBox(),
    card = await node(23).boundingBox();
  await page.mouse.move(card.x + 20, card.y + 12);
  await page.mouse.down();
  await page.mouse.move(card.x - 180, card.y - 88, { steps: 5 });
  await page.waitForTimeout(50);
  assert.ok((await mark.boundingBox()).x < before.x - 5);
  await page.mouse.up();

  // Leaving a presentation puts the handles back on the card at once.
  await page.locator("[data-action=more]").click();
  await page.locator("[data-action=present]").click();
  await map.waitFor({ state: "hidden" });
  await page.waitForTimeout(300);
  await page.locator("[data-action=exit-present]").click();
  await page.waitForTimeout(400);
  const outline = await page
      .locator(".atlasweave-selection-bounds")
      .boundingBox(),
    presented = await page
      .locator(".node.atlasweave-selected .atlasweave-shape-body")
      .first()
      .boundingBox();
  assert.ok(
    Math.abs(outline.x - presented.x) < 4 &&
      Math.abs(outline.width - presented.width) < 6,
    `outline on the card: ${JSON.stringify({ outline, presented })}`,
  );
  for (let i = 0; i < 12; i++) await zoomIn.click();
  await map.waitFor();

  // Zoom to content sits above the map; narrow panes go without a map.
  await page.mouse.move(600, 400);
  await page.mouse.wheel(9000, 9000);
  const recover = await page.locator(".atlasweave-recover").boundingBox();
  assert.ok(recover.y + recover.height <= (await map.boundingBox()).y);
  await page.setViewportSize({ width: 500, height: 800 });
  await map.waitFor({ state: "hidden" });

  // A board opened with the map off offers it.
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.evaluate(async (source) => {
    window.board.destroy();
    const { mount } = await import("/src/canvas.js");
    window.board = mount(document.querySelector("#app"), {
      source,
      showMinimap: false,
    });
  }, source);
  await page.locator(".node").first().waitFor();
  await page.waitForTimeout(300);
  for (let i = 0; i < 12; i++) await zoomIn.click();
  await fold.waitFor();
  assert.ok(await map.isHidden());
  assert.equal(await fold.getAttribute("title"), "Show minimap");
  assert.deepEqual(errors, []);
  console.log("PASS: minimap visibility, navigation, selection and placement.");
} finally {
  await browser.close();
}
