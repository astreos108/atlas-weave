// The first-use guide follows real actions, then stays away until asked for.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { browserOptions } from "./runtime.mjs";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
    deviceScaleFactor: process.env.SHOTS ? 2 : 1,
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(new URL("/session.html", base).href);
  const open = (guide, source = "flowchart LR\n", theme = "light") =>
    page.evaluate(
      async ([guide, source, theme]) => {
        window.board?.destroy();
        document.body.innerHTML = '<div id="app"></div>';
        const { mount } = await import("/src/canvas.js");
        window.states = [];
        window.board = mount(document.querySelector("#app"), {
          source,
          theme,
          guide,
          setGuide: (state) => window.states.push(state),
          save: async () => {},
        });
      },
      [guide, source, theme],
    );
  const shot = (name) =>
    process.env.SHOTS &&
    page.screenshot({ path: `${process.env.SHOTS}/guide-${name}.png` });
  const card = page.locator(".atlasweave-guide"),
    current = card.locator("[aria-current=step]"),
    close = card.locator("button"),
    nodes = page.locator(".node"),
    saved = () => page.evaluate(() => window.states.at(-1));
  const isAt = (step) =>
    page.waitForFunction(
      (step) =>
        document.querySelector(".atlasweave-guide [aria-current=step]")?.dataset
          .step === step,
      step,
    );
  const middle = async () => {
    const b = await nodes.first().boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };

  await open({ steps: [], done: false });
  await card.waitFor();
  assert.equal(await current.getAttribute("data-step"), "add");
  assert.equal(
    await card.evaluate((el) => !!el.closest("[aria-label],[title]")),
    false,
    "nothing for Obsidian to pop up",
  );
  await shot("start");

  await page.mouse.dblclick(500, 400);
  await isAt("move");
  await page.keyboard.type("My idea");
  await page.mouse.click(300, 650);
  await page.waitForTimeout(700);
  await isAt("move");
  assert.deepEqual(await saved(), { steps: ["add"], done: false });

  const [x, y] = await middle();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40, { steps: 6 });
  await page.mouse.up();
  await isAt("edit");
  await shot("middle");

  // Another board picks up where this one is.
  const progress = await saved();
  await open(progress, 'flowchart LR\n  a["Plan"]\n');
  await nodes.first().waitFor();
  await isAt("edit");
  await page.waitForTimeout(300);
  await page.mouse.dblclick(...(await middle()));
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Better plan");
  await page.mouse.click(300, 650);
  await isAt("connect");
  await page.waitForTimeout(700);
  await page.mouse.click(...(await middle()));
  await page.keyboard.press("Tab");
  await current.waitFor({ state: "detached" });
  assert.match(await card.textContent(), /You know the basics/);
  assert.equal((await saved()).done, true);
  await page.keyboard.press("Escape");
  await shot("done");
  await close.click();
  await card.waitFor({ state: "hidden" });

  // Finished or never stored: the guide stays away until asked for.
  for (const state of [await saved(), undefined]) {
    await open(state);
    await page.locator(".atlasweave-empty").waitFor();
    assert.equal(await card.isVisible(), false);
  }
  await page.locator("[data-action=more]").click();
  await shot("menu");
  await page.locator("[data-action=guide]").click();
  await isAt("add");

  // Skipping counts as finished, says where the guide went, and frees focus.
  await close.click();
  await card.waitFor({ state: "hidden" });
  assert.deepEqual(await saved(), { steps: [], done: true });
  assert.match(
    await page.locator(".atlasweave-status").textContent(),
    /Open it again/,
  );
  assert.ok(
    await page
      .locator(".atlasweave-canvas")
      .evaluate((el) => el === document.activeElement),
  );

  // Progress from another open board, and a diagram without editable shapes.
  await page.evaluate(() =>
    window.board.setGuide({ steps: ["add"], done: false }),
  );
  await isAt("move");
  await page.evaluate(() => window.board.setGuide({ steps: [], done: true }));
  await card.waitFor({ state: "hidden" });
  await open(
    { steps: [], done: false },
    "sequenceDiagram\n  A->>B: Hello\n",
    "dark",
  );
  await page.locator(".atlasweave-diagram svg").waitFor();
  assert.equal(await card.isVisible(), false);
  await open({ steps: ["add"], done: false }, "flowchart LR\n", "dark");
  await isAt("move");
  await shot("dark");
  assert.deepEqual(errors, []);
  console.log("PASS: first-use guide steps, progress, skip and replay.");
} finally {
  await browser.close();
}
