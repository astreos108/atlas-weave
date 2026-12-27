// Floating toolbars must not hide the cards around the one being worked on.
// TOOLBAR_REPORT=1 prints every measurement instead of stopping at the first.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { browserOptions } from "./runtime.mjs";
import { serialize } from "../src/model.js";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
const report = !!process.env.TOOLBAR_REPORT;
const failures = [];
const check = (ok, message) => {
  if (ok) return;
  if (!report) assert.fail(message);
  failures.push(message);
};
const WHITE = { fill: "#ffffff", stroke: "#cbd5e1" };
const card = (id, x, y, extra = {}) => ({
  id,
  label: id,
  shape: "rect",
  ...WHITE,
  position: { x, y },
  size: { width: 160, height: 80 },
  ...extra,
});
/** Rows and columns of cards, `gapX` and `gapY` apart. */
const grid = (columns, rows, gapX, gapY) =>
  Array.from({ length: columns * rows }, (_, i) =>
    card(
      `n${i}`,
      (i % columns) * (160 + gapX),
      Math.floor(i / columns) * (80 + gapY),
    ),
  );
const source = (nodes, edges = []) =>
  serialize({
    direction: "LR",
    nodes,
    edges: edges.map(([from, to, label = ""]) => ({ from, to, label })),
  });
const harness = source(
  [
    card("past", 0, 0),
    card("current", 220, 0),
    card("finish", 440, 0),
    card("context", 0, 120),
    card("tools", 220, 120),
    card("milestones", 440, 120),
    {
      id: "goal",
      label: "Goal",
      shape: "frame",
      ...WHITE,
      members: ["past", "current", "finish", "context", "tools", "milestones"],
      position: { x: 220, y: 60 },
      size: { width: 660, height: 260 },
    },
    card("above", 220, -190),
    card("below", 220, 290),
  ],
  [
    ["past", "current"],
    ["current", "finish", "ships"],
    ["context", "tools"],
    ["milestones", "finish"],
  ],
);
const boards = {
  harness,
  grid: source(grid(5, 5, 60, 40)),
  wide: source(grid(6, 3, 24, 24)),
};

const browser = await chromium.launch(browserOptions);
async function open(text, zoom, size = { width: 1400, height: 900 }) {
  const page = await browser.newPage({ viewport: size });
  page.setDefaultTimeout(3000);
  page.on("pageerror", (e) => failures.push(e.message));
  await page.goto(new URL("/session.html", base).href);
  await page.evaluate(
    async ({ text, zoom }) => {
      document.body.innerHTML = '<div id="app"></div>';
      const { mount } = await import("/src/canvas.js");
      window.board = mount(document.querySelector("#app"), {
        source: text,
        save: async () => {},
        ...(zoom && { viewport: zoom }),
      });
    },
    { text, zoom },
  );
  await page.waitForTimeout(250);
  return page;
}
/** Screen area of other cards hidden under a toolbar, as a list. */
const covered = (page, toolbar, own) =>
  page.evaluate(
    ({ toolbar, own }) => {
      const bar = document.querySelector(toolbar);
      if (!bar || bar.hidden || !bar.offsetWidth) return null;
      const a = bar.getBoundingClientRect();
      const host = document.querySelector("#app").getBoundingClientRect();
      const inside =
        a.left >= host.left &&
        a.right <= host.right &&
        a.top >= host.top &&
        a.bottom <= host.bottom;
      const hidden = [];
      for (const el of document.querySelectorAll(".node")) {
        const id = (el.dataset.id || el.id).replace(
          /^flowchart-|-(board|frame|\d+)$/g,
          "",
        );
        if (el.classList.contains("atlasweave-frame-node")) continue;
        const b = el
          .querySelector("rect,polygon,path,circle")
          .getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1)
          hidden.push({ id, own: id === own, area: Math.round(w * h) });
      }
      return { inside, hidden, box: [a.left, a.top, a.width, a.height] };
    },
    { toolbar, own },
  );
const centre = (page, index) =>
  page.evaluate((index) => {
    const node = document.querySelectorAll(".node")[index];
    const b = node
      .querySelector("rect,polygon,path,circle")
      .getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }, index);
try {
  for (const [name, text] of Object.entries(boards)) {
    const page = await open(text);
    const count = await page.locator(".node").count();
    let bad = 0,
      seen = 0;
    for (let i = 0; i < count; i++) {
      const frame = await page
        .locator(".node")
        .nth(i)
        .evaluate((el) => el.classList.contains("atlasweave-frame-node"));
      if (frame) continue;
      const p = await centre(page, i);
      await page.keyboard.press("Escape");
      await page.mouse.click(p.x, p.y);
      const select = await covered(page, ".atlasweave-context");
      await page.keyboard.press("Enter");
      await page.locator("[contenteditable=true]").waitFor();
      const edit = await covered(page, ".atlasweave-text-tools");
      await page.keyboard.press("Escape");
      for (const [kind, result] of Object.entries({ select, edit })) {
        seen++;
        assert.ok(result, `${name} ${i} ${kind}: toolbar shows`);
        check(result.inside, `${name} ${i} ${kind}: toolbar leaves the board`);
        if (result.hidden.length) bad++;
        check(
          !result.hidden.length,
          `${name} ${i} ${kind}: covers ${JSON.stringify(result.hidden)}`,
        );
      }
    }
    console.log(
      `${bad ? "FAIL" : "PASS"}: ${name}, ${bad} of ${seen} toolbars cover a card.`,
    );
    await page.close();
  }
  // Keyboard only: start, branch, return and move without hiding a neighbor.
  {
    const page = await open("flowchart LR\n");
    await page.locator(".atlasweave-canvas").focus();
    const clear = async (bar, step) => {
      const result = await covered(page, bar);
      assert.ok(result, `keyboard ${step}: toolbar shows`);
      check(
        result.inside && !result.hidden.length,
        `keyboard ${step}: covers ${JSON.stringify(result.hidden)}`,
      );
    };
    const write = async (text, step) => {
      await page.locator("[contenteditable=true]").waitFor();
      await page.keyboard.type(text);
      await clear(".atlasweave-text-tools", `${step} typing`);
      await page.keyboard.press("Enter");
      await clear(".atlasweave-context", `${step} selected`);
    };
    await page.keyboard.press("Enter");
    await write("Root", "root");
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      await write(`Child ${i}`, `child ${i}`);
      await page.keyboard.press("Shift+Tab");
      await clear(".atlasweave-context", `back to root ${i}`);
    }
    for (const key of ["ArrowRight", "ArrowDown", "ArrowUp", "ArrowLeft"]) {
      await page.keyboard.press(key);
      await clear(".atlasweave-context", key);
    }
    const labels = await page.evaluate(() => window.board.getSource());
    for (const text of ["Root", "Child 0", "Child 4"])
      assert.ok(labels.includes(text), `${text} was typed in full`);
    assert.equal(labels.match(/-->/g).length, 5);
    await page.close();
  }
  // Panning carries the toolbar along instead of letting it hop around.
  {
    const page = await open(boards.grid);
    const p = await centre(page, 12);
    await page.mouse.click(p.x, p.y);
    const offset = async () => {
      const bar = (await covered(page, ".atlasweave-context")).box,
        card = await centre(page, 12);
      return [bar[0] - card.x, bar[1] - card.y].map(Math.round);
    };
    const before = await offset();
    for (let i = 0; i < 6; i++) await page.mouse.wheel(6, 5);
    await page.waitForTimeout(80);
    const after = await offset();
    check(
      Math.abs(before[0] - after[0]) <= 1 &&
        Math.abs(before[1] - after[1]) <= 1,
      `pan moved the toolbar from ${before} to ${after}`,
    );
    // Colors open without covering another card.
    await page.locator('.atlasweave-context [data-selection="color"]').click();
    const colors = await covered(page, ".atlasweave-palette");
    check(colors, "colors open");
    check(
      colors && !colors.hidden.length,
      `colors cover ${JSON.stringify(colors?.hidden)}`,
    );
    await page.close();
  }
  // A connection keeps its toolbar beside the line, off both cards.
  {
    const page = await open(boards.harness);
    // Its label is placed far above; the frame title sits between them.
    const find = (id) =>
      page.evaluate(
        (id) =>
          [...document.querySelectorAll(".node")].findIndex(
            (n) => n.textContent === id,
          ),
        id,
      );
    const a = await centre(page, await find("current")),
      b = await centre(page, await find("finish"));
    const line = { x: (a.x + b.x) / 2 - 12, y: a.y };
    await page.mouse.click(line.x, line.y);
    const { box, hidden } = await covered(page, ".atlasweave-context");
    check(!hidden.length, `connection: covers ${JSON.stringify(hidden)}`);
    const away = Math.max(box[1] - line.y, line.y - box[1] - box[3]);
    check(away < 200, `connection: toolbar is ${Math.round(away)}px away`);
    await page.close();
  }
  // Quick zoom steps overlap their glide; the toolbar must follow the last one.
  {
    const page = await open(source(grid(5, 5, 60, 40)));
    await page.setViewportSize({ width: 680, height: 720 });
    await page.getByRole("button", { name: "Fit diagram" }).click();
    await page.waitForTimeout(400);
    const p = await centre(page, 12);
    await page.mouse.click(p.x, p.y);
    for (let i = 0; i < 5; i++)
      await page.getByRole("button", { name: "Zoom in" }).click();
    await page.waitForTimeout(400);
    const { hidden } = await covered(page, ".atlasweave-context");
    check(!hidden.length, `quick zoom: covers ${JSON.stringify(hidden)}`);
    await page.close();
  }
  // With no free place left, the cards beside the selection stay visible.
  {
    const page = await open(source(grid(9, 12, 20, 20)));
    await page.mouse.move(700, 450);
    await page.keyboard.down("Control");
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -60);
    await page.keyboard.up("Control");
    await page.waitForTimeout(100);
    const middle = 4 + 9 * 5;
    const p = await centre(page, middle);
    await page.mouse.click(p.x, p.y);
    const { hidden, inside } = await covered(page, ".atlasweave-context");
    check(inside, "full board: toolbar leaves the board");
    const close = [-10, -9, -8, -1, 0, 1, 8, 9, 10].map(
      (step) => `n${middle + step}`,
    );
    check(
      !hidden.some((h) => close.includes(h.id)),
      `full board: covers ${JSON.stringify(hidden)}`,
    );
    await page.close();
  }
  if (report) console.log(failures.join("\n"));
  else assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
