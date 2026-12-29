// Shared by the paper-speed and recording-findings suites: a mounted board
// driven with real pointer and key events, addressed in world coordinates.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { browserOptions } from "./runtime.mjs";
import { parse, serialize } from "../src/model.js";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
export const WHITE = { fill: "#ffffff", stroke: "#cbd5e1" };
export const card = (id, x, y, extra = {}) => ({
  id,
  label: id.toUpperCase(),
  shape: "rect",
  ...WHITE,
  position: { x, y },
  size: { width: 160, height: 80 },
  ...extra,
});
export const board = (nodes, edges = []) =>
  serialize({
    direction: "LR",
    nodes,
    edges: edges.map((e) => ({ label: "", ...e })),
  });

export const browser = await chromium.launch(browserOptions);
export async function open(source, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(new URL("/session.html", base).href);
  const mount = (source, options) =>
    page.evaluate(
      async ({ source, options }) => {
        window.board?.destroy();
        let host = document.querySelector("#app");
        if (!host) {
          host = document.createElement("div");
          host.id = "app";
          document.body.append(host);
        }
        const { mount } = await import("/src/canvas.js");
        window.board = mount(host, {
          source,
          title: "Paper",
          save: async () => {},
          ...options,
        });
      },
      { source, options },
    );
  const ui = {
    page,
    errors,
    mount,
    key: (k) => page.keyboard.press(k),
    type: (t) => page.keyboard.type(t),
    source: () => page.evaluate(() => window.board.getSource()),
    model: async () => parse(await ui.source()),
    node: async (id) => (await ui.model()).nodes.find((n) => n.id === id),
    snapshot: () => page.evaluate(() => window.board.snapshot()),
    async at(x, y) {
      return page.evaluate(
        ({ x, y }) => {
          const p = new DOMPoint(x, y).matrixTransform(
            document.querySelector(".atlasweave-diagram svg").getScreenCTM(),
          );
          return { x: p.x, y: p.y };
        },
        { x, y },
      );
    },
    async click(x, y, options) {
      const p = await ui.at(x, y);
      await page.mouse.click(p.x, p.y, options);
    },
    async dblclick(x, y) {
      const p = await ui.at(x, y);
      await page.mouse.dblclick(p.x, p.y);
    },
    async drag(from, to, { hold, release = true, steps = 8 } = {}) {
      const a = await ui.at(...from),
        b = await ui.at(...to);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps });
      await ui.frame();
      await hold?.();
      if (release) await page.mouse.up();
      await ui.frame();
    },
    frame: () =>
      page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      ),
    byRole: (role, name) => page.getByRole(role, { name, exact: true }),
    status: () => page.locator(".atlasweave-status").innerText(),
    async settle() {
      await page.locator(".node").first().waitFor();
      await page.waitForTimeout(260);
    },
    canvas: () =>
      page.evaluate(() => document.querySelector(".atlasweave-canvas").focus()),
    async paste(text, html = "") {
      await page.locator(".atlasweave-canvas").evaluate(
        (el, { text, html }) => {
          el.focus();
          const d = new DataTransfer();
          d.setData("text/plain", text);
          if (html) d.setData("text/html", html);
          el.dispatchEvent(
            new ClipboardEvent("paste", {
              clipboardData: d,
              bubbles: true,
              cancelable: true,
            }),
          );
        },
        { text, html },
      );
      await page.waitForTimeout(250);
    },
    close: () => context.close(),
  };
  await mount(source, options);
  if (parse(source).nodes.length) await ui.settle();
  else await page.waitForTimeout(300);
  return ui;
}
export const near = (a, b, tolerance = 1, message = "") =>
  assert.ok(
    Math.abs(a - b) <= tolerance,
    `${message} expected ${b} ± ${tolerance}, got ${a}`,
  );
