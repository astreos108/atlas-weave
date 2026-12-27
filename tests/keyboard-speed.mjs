import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { browserOptions } from "./runtime.mjs";
import { parse } from "../src/model.js";
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage();
  await page.goto(
    new URL(
      "/session.html",
      process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213",
    ).href,
  );
  await page.evaluate(async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const { mount } = await import("/src/canvas.js");
    window.board = mount(document.querySelector("#app"), {
      source: "flowchart LR\n",
      save: async () => {},
    });
  });
  await page.waitForTimeout(300);
  await page.locator(".atlasweave-canvas").focus();
  await page.keyboard.press("Enter");
  await page.locator("[contenteditable=true]").waitFor();
  await page.keyboard.type("Root");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.locator("[contenteditable=true]").waitFor();
  await page.keyboard.type("Child");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  assert.equal(
    await page.locator("[contenteditable=true]").innerText(),
    "Root",
  );
  await page.keyboard.press("Escape");
  const model = parse(await page.evaluate(() => window.board.getSource()));
  assert.equal(model.nodes.length, 2);
  assert.equal(model.edges.length, 1);
  console.log(
    "PASS: keyboard-only start, immediate typing, child creation and return to parent.",
  );
} finally {
  await browser.close();
}
