// One tip per tool, with its shortcut, that never outlives the pointer.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { browserOptions } from "./runtime.mjs";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.locator(".node").first().waitFor();
  const tip = page.locator(".atlasweave-tooltip"),
    hand = page.locator('[data-tool="hand"]'),
    connect = page.locator('[data-tool="connect"]');
  await hand.hover();
  await tip.waitFor();
  assert.equal(await tip.textContent(), "Pan: H or Space");
  assert.equal(await hand.getAttribute("title"), null, "no second native tip");
  const [bar, box] = [
    await page.locator(".atlasweave-toolbar").boundingBox(),
    await tip.boundingBox(),
  ];
  assert.ok(box.x >= bar.x + bar.width, "the tip clears the upright toolbar");
  await connect.hover();
  await page.waitForFunction(
    () =>
      document.querySelector(".atlasweave-tooltip").textContent ===
      "Connect shapes: C",
  );
  assert.equal(await hand.getAttribute("title"), "Pan (H or Space)");
  await page.mouse.move(700, 700);
  await tip.waitFor({ state: "hidden" });
  assert.equal(await connect.getAttribute("title"), "Connect shapes (C)");

  // Pressing a tool that redraws its own toolbar leaves no tip behind.
  await page.locator(".node").first().click();
  const copy = page.locator('.atlasweave-context [data-selection="duplicate"]');
  await copy.hover();
  await tip.waitFor();
  assert.match(await tip.textContent(), /^Duplicate shape: (⌘|Ctrl) \+ D$/);
  await copy.click();
  await tip.waitFor({ state: "hidden" });

  // Picture menus say in words what is chosen, and start on it.
  await page.locator(".node").first().click();
  const sizing = page.locator('.atlasweave-context [data-pick="sizing"]');
  assert.equal(await sizing.textContent(), "  ", "symbols only");
  await sizing.focus();
  await page.keyboard.press("Enter");
  const checked = page.locator(
    ".atlasweave-selection-menu [aria-checked=true]",
  );
  assert.equal(
    await checked.getAttribute("aria-label"),
    "Grow the box to fit the text",
  );
  assert.ok(await checked.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  assert.equal(
    await sizing.getAttribute("aria-label"),
    "Text sizing: Resize the text to fit the box",
  );

  // Only one menu of the toolbar is open at a time.
  const menu = page.locator(".atlasweave-selection-menu"),
    palette = page.locator(".atlasweave-palette"),
    color = page.locator('.atlasweave-context [data-selection="color"]');
  await page.locator(".node").first().click();
  await sizing.click();
  await menu.waitFor();
  await color.click();
  await palette.waitFor();
  assert.ok(await menu.isHidden(), "the color palette replaces the menu");
  await color.click();

  await page.locator(".node").first().dblclick();
  await page.locator(".atlasweave-text-tools [aria-label=Bold]").hover();
  await tip.waitFor();
  assert.match(await tip.textContent(), /^Bold: (⌘|Ctrl) \+ B$/);
  assert.deepEqual(errors, []);
  console.log("PASS: toolbar tips, shortcuts and restored titles.");
} finally {
  await browser.close();
}
