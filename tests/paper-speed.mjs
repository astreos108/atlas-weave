// One deterministic case per paper-speed issue. By default the first failure
// stops the run. PAPER_SPEED_REPORT=<file> records every case instead, which
// is how the pre-fix baseline in docs/paper-speed/LEDGER.md was produced.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { browserOptions } from "./runtime.mjs";
import { parse, serialize } from "../src/model.js";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
const report = process.env.PAPER_SPEED_REPORT;
const only = process.env.PAPER_SPEED_ONLY?.split(",");
const WHITE = { fill: "#ffffff", stroke: "#cbd5e1" };
const card = (id, x, y, extra = {}) => ({
  id,
  label: id.toUpperCase(),
  shape: "rect",
  ...WHITE,
  position: { x, y },
  size: { width: 160, height: 80 },
  ...extra,
});
const board = (nodes, edges = []) =>
  serialize({
    direction: "LR",
    nodes,
    edges: edges.map((e) => ({ label: "", ...e })),
  });
const cases = [];
const test = (id, name, run) => cases.push({ id, name, run });

const browser = await chromium.launch(browserOptions);
async function open(source, options = {}) {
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
const near = (a, b, tolerance = 1, message = "") =>
  assert.ok(
    Math.abs(a - b) <= tolerance,
    `${message} expected ${b} ± ${tolerance}, got ${a}`,
  );
const pair = () => [card("a", 0, 0), card("b", 400, 0)];

test("1", "a new card accepts typing from the first keystroke", async () => {
  for (const place of ["tool", "double-click"]) {
    const ui = await open(board([card("a", 0, 0), card("z", 900, 500)]));
    if (place === "tool") {
      await ui.key("Escape");
      await ui.canvas();
      await ui.key("r");
      await ui.click(400, 260);
    } else await ui.dblclick(400, 260);
    await ui.type("doc thoughts");
    await ui.key("Enter");
    const m = await ui.model();
    assert.equal(m.nodes.length, 3, place);
    assert.equal(m.nodes.at(-1).label, "doc thoughts", place);
    assert.equal(
      await ui.byRole("button", "Rename board").innerText(),
      "Paper",
    );
    await ui.key("ControlOrMeta+z");
    assert.equal((await ui.model()).nodes.length, 2, "one undo per thought");
    await ui.key("ControlOrMeta+Shift+z");
    assert.equal((await ui.model()).nodes.at(-1).label, "doc thoughts");
    assert.deepEqual(ui.errors, []);
    await ui.close();
  }
});
test("1", "composition commits once in a new card", async () => {
  const ui = await open(board([card("a", 0, 0), card("z", 900, 500)]));
  await ui.canvas();
  await ui.key("r");
  await ui.click(400, 260);
  const cdp = await ui.page.context().newCDPSession(ui.page);
  await cdp.send("Input.imeSetComposition", {
    text: "かん",
    selectionStart: 2,
    selectionEnd: 2,
  });
  await cdp.send("Input.insertText", { text: "漢字" });
  await ui.key("Enter");
  assert.equal((await ui.model()).nodes.at(-1).label, "漢字");
  await ui.close();
});
test("2", "pan crosses handles and ends on release or blur", async () => {
  const ui = await open(board(pair()));
  await ui.click(0, 0);
  await ui.key("h");
  const pan = async () => (await ui.snapshot()).viewport.pan;
  let before = await pan();
  const a = await ui.at(81, 0); // right resize grip and port of the card
  await ui.page.mouse.move(a.x, a.y);
  await ui.page.mouse.down();
  const toolbar = await ui.page
    .getByRole("navigation", { name: "Board tools" })
    .boundingBox();
  await ui.page.mouse.move(toolbar.x + 10, toolbar.y + 20, { steps: 8 });
  await ui.frame();
  near((await pan()).x - before.x, toolbar.x + 10 - a.x, 1, "pan follows");
  await ui.page.mouse.up();
  before = await pan();
  await ui.page.mouse.move(700, 600, { steps: 3 });
  await ui.frame();
  assert.deepEqual(await pan(), before, "release ends the pan");
  await ui.page.mouse.down();
  await ui.page.mouse.move(740, 620, { steps: 3 });
  await ui.frame();
  await ui.page.evaluate(() => window.dispatchEvent(new Event("blur")));
  before = await pan();
  await ui.page.mouse.move(900, 700, { steps: 3 });
  await ui.frame();
  assert.deepEqual(await pan(), before, "blur ends the pan");
  await ui.page.mouse.up();
  assert.equal((await ui.model()).nodes.length, 2);
  await ui.close();
});
test(
  "2",
  "a lost release never leaves an object following the pointer",
  async () => {
    const ui = await open(board(pair()));
    await ui.drag([0, 0], [40, 200], { release: false });
    // The release happened outside the window: the next move has no button.
    await ui.page.evaluate(() =>
      document.querySelector(".atlasweave-canvas").dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          pointerId: 1,
          pointerType: "mouse",
          buttons: 0,
          clientX: 900,
          clientY: 700,
        }),
      ),
    );
    await ui.frame();
    const settled = (await ui.node("a")).position;
    await ui.page.mouse.move(1000, 300, { steps: 4 });
    await ui.frame();
    await ui.page.mouse.up();
    assert.deepEqual((await ui.node("a")).position, settled);
    near(settled.y, 200, 1);
    await ui.close();
  },
);
test("3", "each Cmd+D makes one stationary selected copy", async () => {
  const ui = await open(board([card("a", 0, 0), card("z", 900, 700)]));
  await ui.click(0, 0);
  for (let i = 1; i <= 3; i++) {
    await ui.key("ControlOrMeta+d");
    assert.equal((await ui.model()).nodes.length, 2 + i);
    assert.equal((await ui.snapshot()).selectedNodes.length, 1);
  }
  const saved = await ui.source();
  await ui.page.mouse.move(300, 300, { steps: 5 });
  await ui.page.mouse.move(900, 500, { steps: 5 });
  await ui.frame();
  assert.equal(await ui.source(), saved, "copies stay put");
  for (let i = 0; i < 3; i++) await ui.key("ControlOrMeta+z");
  assert.equal((await ui.model()).nodes.length, 2, "one undo per press");
  await ui.close();
});
test("3", "a click with a little hand jitter never resizes", async () => {
  const ui = await open(board(pair()));
  await ui.click(0, 0);
  const saved = await ui.source();
  const box = await ui.page.locator("[data-resize=se]").boundingBox();
  await ui.page.mouse.move(box.x + 4, box.y + 4);
  await ui.page.mouse.down();
  await ui.page.mouse.move(box.x + 6, box.y + 5);
  await ui.frame();
  await ui.page.mouse.up();
  assert.equal(await ui.source(), saved);
  await ui.close();
});
const framedLabel = () => [
  {
    id: "f",
    label: "Group",
    shape: "frame",
    fill: "#ede9fe",
    stroke: "#a78bfa",
    position: { x: 200, y: 100 },
    size: { width: 900, height: 600 },
    members: ["t", "a"],
  },
  card("a", 0, 200),
  {
    id: "t",
    label: "note",
    shape: "text",
    ...WHITE,
    position: { x: 400, y: 0 },
    size: { width: 34, height: 24 },
  },
];
test("4", "one click picks a small label inside a frame", async () => {
  const ui = await open(board(framedLabel()));
  for (let i = 0; i < 4; i++) await ui.byRole("button", "Zoom out").click();
  await ui.page.waitForTimeout(300);
  const t = await ui.at(400, 0);
  const box = await ui.page.locator(".atlasweave-text-node").boundingBox();
  await ui.page.mouse.click(t.x, box.y + box.height + 4);
  assert.deepEqual((await ui.snapshot()).selectedNodes, ["t"]);
  await ui.drag([400, 0], [500, 100]);
  const m = await ui.model();
  near(m.nodes.find((n) => n.id === "t").position.x, 500, 12);
  assert.deepEqual(m.nodes.find((n) => n.id === "f").position, {
    x: 200,
    y: 100,
  });
  await ui.close();
});
test("4", "dragging the body of a small selected card moves it", async () => {
  const ui = await open(
    board([
      card("a", 0, 0, { size: { width: 80, height: 48 } }),
      card("z", 3000, 1500),
    ]),
  );
  await ui.click(0, 0);
  await ui.drag([0, -18], [200, 182]);
  const a = await ui.node("a");
  assert.deepEqual(a.size, { width: 80, height: 48 }, "no accidental resize");
  assert.ok(a.position.x > 150, "the card moved");
  await ui.close();
});
test("5", "duplication repeats the last placement, per selection", async () => {
  const ui = await open(
    board([card("a", 0, 0), card("b", 0, 500), card("z", 1200, 700)]),
  );
  await ui.click(0, 0);
  await ui.key("ControlOrMeta+d");
  let copy = (await ui.model()).nodes.at(-1);
  await ui.drag([copy.position.x, copy.position.y], [240, 0]);
  copy = (await ui.model()).nodes.at(-1);
  assert.deepEqual(copy.position, { x: 240, y: 0 });
  await ui.key("ControlOrMeta+d");
  await ui.key("ControlOrMeta+d");
  const m = await ui.model();
  assert.deepEqual(
    m.nodes.slice(-2).map((n) => n.position),
    [
      { x: 480, y: 0 },
      { x: 720, y: 0 },
    ],
    "the row repeats",
  );
  await ui.click(0, 500);
  await ui.key("ControlOrMeta+d");
  const other = (await ui.model()).nodes.at(-1).position;
  assert.notDeepEqual(other, { x: 240, y: 500 }, "a new selection starts over");
  await ui.close();
});
test(
  "5",
  "the duplicate button previews where the copy will land",
  async () => {
    const ui = await open(board([card("a", 0, 0), card("z", 900, 500)]));
    await ui.click(0, 0);
    await ui.page.locator("[data-selection=duplicate]").hover();
    const ghost = await ui.page
      .locator(".atlasweave-thought-ghost")
      .boundingBox();
    assert.ok(ghost, "a preview is visible");
    await ui.page.locator("[data-selection=duplicate]").click();
    const copy = (await ui.model()).nodes.at(-1);
    const p = await ui.at(copy.position.x, copy.position.y);
    near(ghost.x + ghost.width / 2, p.x, 2);
    near(ghost.y + ghost.height / 2, p.y, 2);
    await ui.close();
  },
);
test("6", "a floating label becomes a connectable shape in place", async () => {
  const ui = await open(
    board([
      {
        id: "t",
        label: "**Bold** label",
        shape: "text",
        ...WHITE,
        link: "Notes/One",
        textSize: 20,
        position: { x: 0, y: 0 },
        size: { width: 120, height: 28 },
      },
      card("b", 400, 0),
    ]),
  );
  await ui.click(0, 0);
  await ui.byRole("combobox", "Shape type").selectOption("rect");
  const t = await ui.node("t");
  assert.equal(t.shape, "rect");
  assert.equal(t.label, "**Bold** label");
  assert.equal(t.link, "Notes/One");
  assert.equal(t.textSize, 20);
  near(t.position.x, 0, 2);
  near(t.position.y, 0, 2);
  await ui.key("ControlOrMeta+z");
  assert.equal((await ui.node("t")).shape, "text");
  await ui.close();
});
test("7", "a frame takes exactly the selection", async () => {
  const ui = await open(
    board([card("a", 0, 0), card("b", 200, 0), card("c", 390, 0)]),
  );
  await ui.click(0, 0);
  await ui.page.keyboard.down("Shift");
  await ui.click(200, 0);
  await ui.page.keyboard.up("Shift");
  await ui.canvas();
  await ui.key("Shift+Period");
  await ui.key("Escape");
  let m = await ui.model();
  const frame = m.nodes.find((n) => n.shape === "frame");
  assert.deepEqual([...frame.members].sort(), ["a", "b"]);
  const top = frame.position.y - frame.size.height / 2;
  await ui.drag(
    [frame.position.x, top + 14],
    [frame.position.x, top + 14 + 200],
  );
  m = await ui.model();
  assert.deepEqual(m.nodes.find((n) => n.id === "c").position, {
    x: 390,
    y: 0,
  });
  near(m.nodes.find((n) => n.id === "a").position.y, 200, 10);
  await ui.close();
});
test("8", "connecting near a card never makes a third card", async () => {
  const ui = await open(board(pair()));
  await ui.click(0, 0);
  let marked;
  await ui.drag([80, 0], [302, 8], {
    hold: async () => {
      marked = await ui.page.locator(".atlasweave-target").count();
      assert.equal(
        await ui.page
          .locator(".atlasweave-thought-ghost:not([hidden])")
          .count(),
        0,
      );
    },
  });
  const m = await ui.model();
  assert.equal(marked, 1);
  assert.equal(m.nodes.length, 2);
  assert.deepEqual(
    m.edges.map((e) => [e.from, e.to]),
    [["a", "b"]],
  );
  await ui.close();
});
test(
  "8",
  "a deliberate new card stays in its frame and matches its preview",
  async () => {
    const ui = await open(
      board([
        {
          id: "f",
          label: "Group",
          shape: "frame",
          fill: "#ede9fe",
          stroke: "#a78bfa",
          position: { x: 200, y: 0 },
          size: { width: 700, height: 500 },
          members: ["a"],
        },
        card("a", 0, 0),
      ]),
    );
    await ui.click(0, 0);
    let ghost;
    await ui.drag([80, 0], [490, 180], {
      hold: async () =>
        (ghost = await ui.page
          .locator(".atlasweave-thought-ghost")
          .boundingBox()),
    });
    const m = await ui.model();
    const made = m.nodes.at(-1);
    const p = await ui.at(made.position.x, made.position.y);
    near(ghost.x + ghost.width / 2, p.x, 2);
    near(ghost.y + ghost.height / 2, p.y, 2);
    assert.ok(m.nodes.find((n) => n.id === "f").members.includes(made.id));
    assert.ok(made.position.x + 80 <= 550, "the card stays inside the frame");
    await ui.close();
  },
);
test("9", "facing neighbours connect with one direct line", async () => {
  const ui = await open(
    board(
      [card("a", 0, 0), card("b", 320, 30)],
      [{ from: "a", to: "b", routing: "auto", fromSide: "right", toRatio: 0 }],
    ),
  );
  const d = await ui.page.locator(".atlasweave-edge-line").getAttribute("d");
  assert.ok(!d.includes("Q"), d);
  const height = await ui.page
    .locator(".atlasweave-edge-line")
    .evaluate((el) => el.getBoundingClientRect().height);
  assert.equal(height, 0, "horizontal");
  await ui.close();
});
test("9", "the receiving port shows before release", async () => {
  const ui = await open(board(pair()));
  await ui.click(0, 0);
  await ui.drag([80, 0], [330, 22], {
    hold: async () =>
      assert.equal(
        await ui.page.locator(".atlasweave-connector-port").count(),
        1,
      ),
  });
  await ui.close();
});
test("10", "pasted white shapes stay white", async () => {
  const ui = await open(board([card("a", 0, 0)]));
  await ui.paste(
    '<svg xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="160" height="80" fill="#fff" stroke="black"/><text x="80" y="40">White one</text></svg>',
  );
  await ui.paste(
    JSON.stringify({
      type: "excalidraw/clipboard",
      elements: [
        {
          id: "e",
          type: "rectangle",
          x: 0,
          y: 0,
          width: 160,
          height: 80,
          backgroundColor: "transparent",
          strokeColor: "#1e1e1e",
        },
      ],
    }),
  );
  await ui.key("Escape");
  const m = await ui.model();
  assert.deepEqual(
    m.nodes.slice(1).map((n) => n.fill),
    ["#ffffff", "#ffffff"],
  );
  await ui.mount(await ui.source());
  await ui.settle();
  const fills = await ui.page
    .locator(".atlasweave-shape-body")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fill));
  assert.ok(
    fills.every((f) => f === "rgb(255, 255, 255)"),
    fills.join(),
  );
  await ui.close();
});
test("11", "reopening a board restores its viewport", async () => {
  const ui = await open(board(pair()));
  await ui.page.mouse.move(500, 400);
  await ui.page.mouse.wheel(120, 90);
  await ui.byRole("button", "Zoom in").click();
  await ui.page.waitForTimeout(300);
  const before = (await ui.snapshot()).viewport;
  const session = await ui.page.evaluate(() => window.board.getEditorSession());
  await ui.mount(await ui.source(), { editorSession: session });
  await ui.settle();
  const after = (await ui.snapshot()).viewport;
  near(after.zoom, before.zoom, 0.001);
  near(after.pan.x, before.pan.x, 0.5);
  near(after.pan.y, before.pan.y, 0.5);
  assert.ok(!(await ui.source()).includes("viewport"));
  await ui.close();
});
test("12", "zoom is fine-grained and anchored at the pointer", async () => {
  const ui = await open(board(pair()));
  const world = await ui.at(400, 0);
  await ui.page.mouse.move(world.x, world.y);
  const zoom = async () => (await ui.snapshot()).viewport.zoom;
  const before = await zoom();
  await ui.page.keyboard.down("Control");
  await ui.page.mouse.wheel(0, -120);
  await ui.page.keyboard.up("Control");
  await ui.frame();
  const ratio = (await zoom()) / before;
  assert.ok(ratio > 1.02 && ratio <= 1.12, `one wheel notch is ${ratio}`);
  const after = await ui.at(400, 0);
  near(after.x, world.x, 1);
  near(after.y, world.y, 1);
  await ui.close();
});
test("12", "zooming keeps an open editor and its draft", async () => {
  const ui = await open(board(pair()));
  await ui.dblclick(0, 0);
  await ui.type("half a thou");
  const p = await ui.at(200, 250);
  await ui.page.mouse.move(p.x, p.y);
  await ui.page.keyboard.down("Control");
  await ui.page.mouse.wheel(0, -40);
  await ui.page.keyboard.up("Control");
  await ui.type("ght");
  await ui.key("Enter");
  assert.equal((await ui.node("a")).label, "half a thought");
  await ui.close();
});
const LONG =
  "A deliberately long thought that cannot possibly fit into a small card because it keeps going well past the third visible line";
test("13", "text sizing is a choice and never discards text", async () => {
  const ui = await open(board([card("a", 0, 0, { label: LONG })]));
  const spans = () =>
    ui.page.locator(".node text").evaluate((el) => {
      const rows = new Map();
      for (const s of el.querySelectorAll("tspan"))
        rows.set(
          s.getAttribute("y"),
          (rows.get(s.getAttribute("y")) || "") + s.textContent,
        );
      return [...rows.values()];
    });
  await ui.click(0, 0);
  const choice = ui.byRole("combobox", "Text sizing");
  await choice.selectOption("fixed");
  let lines = await spans();
  assert.ok(lines.at(-1).endsWith("…"), "ellipsis on the last visible line");
  assert.ok(lines.length > 1);
  await choice.selectOption("fit");
  lines = await spans();
  assert.ok(!lines.at(-1).endsWith("…"), "all text fits");
  assert.deepEqual((await ui.node("a")).size, { width: 160, height: 80 });
  await choice.selectOption("grow");
  assert.ok((await ui.node("a")).size.height > 80);
  assert.equal((await ui.node("a")).label, LONG);
  await ui.close();
});
test("14", "a card snaps to the visible edge of floating text", async () => {
  const ui = await open(
    board([
      {
        id: "t",
        label: "Wide wrapped box",
        shape: "text",
        textWrap: true,
        textAlign: "right",
        ...WHITE,
        position: { x: 0, y: 0 },
        size: { width: 400, height: 24 },
      },
      card("a", 0, 200),
    ]),
  );
  const left = await ui.page.locator(".atlasweave-text-node").evaluate((el) => {
    const svg = el.ownerSVGElement;
    const b = el.querySelector("text").getBoundingClientRect();
    return new DOMPoint(b.left, b.top).matrixTransform(
      svg.getScreenCTM().inverse(),
    ).x;
  });
  await ui.drag([0, 200], [left + 80 + 3, 200]);
  near((await ui.node("a")).position.x - 80, left, 1.5, "visible left edge");
  await ui.close();
});
test("15", "extending a row repeats its gap", async () => {
  const ui = await open(
    board([card("a", 0, 0), card("b", 210, 0), card("c", 500, 300)]),
  );
  let guides;
  await ui.drag([500, 300], [424, 3], {
    hold: async () =>
      (guides = await ui.page.locator(".atlasweave-guides line").count()),
  });
  const c = await ui.node("c");
  near(c.position.x, 420, 0.5);
  near(c.position.y, 0, 0.5);
  assert.ok(guides >= 2);
  await ui.close();
});
test("16", "nearby peers outrank distant ones, Alt bypasses", async () => {
  const far = card("far", 604, 560);
  const ui = await open(board([card("a", 600, 0), far, card("m", 0, 300)]));
  await ui.drag([0, 300], [604, 130]);
  near((await ui.node("m")).position.x, 600, 0.5);
  await ui.page.keyboard.down("Alt");
  await ui.drag([600, (await ui.node("m")).position.y], [607, 133]);
  await ui.page.keyboard.up("Alt");
  near((await ui.node("m")).position.x, 607, 0.8);
  await ui.close();
});
test("17", "every matching peer is shown before release", async () => {
  const ui = await open(
    board([
      card("a", 0, 0),
      card("b", 0, 140),
      card("c", 0, 280),
      card("m", 500, 420),
    ]),
  );
  await ui.drag([500, 420], [3, 422], {
    hold: async () =>
      assert.ok(
        (await ui.page.locator(".atlasweave-guides line").count()) >= 3,
      ),
  });
  await ui.close();
});
test("18", "bulk text size and alignment are single undo steps", async () => {
  const ui = await open(
    board([
      card("a", 0, 0, { textSize: 20 }),
      card("b", 300, 0),
      card("c", 600, 0),
    ]),
  );
  await ui.click(0, 0);
  await ui.page.keyboard.down("Shift");
  await ui.click(300, 0);
  await ui.page.keyboard.up("Shift");
  const start = await ui.source();
  const size = ui.byRole("spinbutton", "Selected text size");
  assert.equal(await size.inputValue(), "", "a mixed size reads as mixed");
  await size.fill("24");
  await size.press("Enter");
  let m = await ui.model();
  assert.deepEqual(
    m.nodes.map((n) => n.textSize),
    [24, 24, undefined],
  );
  await ui.byRole("button", "Text alignment").click();
  await ui.byRole("menuitem", "Align text left").click();
  m = await ui.model();
  assert.deepEqual(
    m.nodes.map((n) => n.textAlign),
    ["left", "left", undefined],
  );
  assert.equal((await ui.snapshot()).selectedNodes.length, 2);
  await ui.canvas();
  await ui.key("ControlOrMeta+z");
  await ui.key("ControlOrMeta+z");
  assert.deepEqual(parse(await ui.source()), {
    ...parse(start),
  });
  await ui.close();
});
test("19", "undo reverses one gesture and shows what changed", async () => {
  const ui = await open(
    board([
      card("a", 0, 0, { label: "Harness Engineering" }),
      card("b", 500, 0),
    ]),
  );
  await ui.dblclick(0, 0);
  await ui.type("Pi Roam");
  await ui.key("Enter");
  await ui.click(0, 0);
  await ui.drag([0, 0], [0, 200]);
  assert.equal((await ui.node("a")).position.y, 200);
  await ui.key("ControlOrMeta+z");
  let a = await ui.node("a");
  assert.deepEqual([a.position.y, a.label], [0, "Pi Roam"]);
  assert.deepEqual((await ui.snapshot()).selectedNodes, ["a"]);
  assert.match(await ui.status(), /^Undid: moved/i);
  await ui.key("ControlOrMeta+z");
  assert.equal((await ui.node("a")).label, "Harness Engineering");
  await ui.key("ControlOrMeta+Shift+z");
  await ui.key("ControlOrMeta+Shift+z");
  a = await ui.node("a");
  assert.deepEqual([a.position.y, a.label], [200, "Pi Roam"]);
  await ui.close();
});
const nested = () => [
  {
    id: "outer",
    label: "Outer",
    shape: "frame",
    fill: "#ede9fe",
    stroke: "#a78bfa",
    position: { x: 200, y: 100 },
    size: { width: 900, height: 600 },
    members: ["inner"],
  },
  {
    id: "inner",
    label: "Inner",
    shape: "frame",
    fill: "#ede9fe",
    stroke: "#a78bfa",
    position: { x: 200, y: 100 },
    size: { width: 400, height: 300 },
    members: ["a"],
  },
  card("a", 200, 100),
];
test("20", "Option resize holds the center and still snaps", async () => {
  const ui = await open(
    board([
      card("a", 0, 0),
      card("b", 163, 300, { size: { width: 160, height: 80 } }),
    ]),
  );
  await ui.click(0, 0);
  const grip = await ui.page.locator("[data-resize=e]").boundingBox();
  const zoom = (await ui.snapshot()).viewport.zoom;
  await ui.page.keyboard.down("Alt");
  const x = grip.x + grip.width / 2,
    y = grip.y + 4;
  await ui.page.mouse.move(x, y);
  await ui.page.mouse.down();
  await ui.page.mouse.move(x + 80 * zoom, y, { steps: 6 });
  await ui.frame();
  const guides = await ui.page.locator(".atlasweave-guides line").count();
  await ui.page.mouse.up();
  await ui.page.keyboard.up("Alt");
  const a = await ui.node("a");
  assert.deepEqual(a.position, { x: 0, y: 0 }, "center holds");
  near(a.size.width, 326, 1, "the edge meets its neighbour");
  assert.ok(guides > 0, "guides remain visible");
  await ui.close();
});
test("20", "nested frames read as different depths", async () => {
  const ui = await open(board(nested()));
  const depths = await ui.page
    .locator(".atlasweave-frame-node")
    .evaluateAll((els) => els.map((el) => el.dataset.depth));
  assert.deepEqual(depths.sort(), ["0", "1"]);
  await ui.close();
});
test("21", "connector labels move freely and stay where placed", async () => {
  const ui = await open(
    board(pair(), [{ from: "a", to: "b", label: "leads to", routing: "auto" }]),
  );
  const label = ui.page.locator(".atlasweave-wire-label");
  const zoom = (await ui.snapshot()).viewport.zoom;
  const box = await label.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await ui.page.mouse.move(x, y);
  await ui.page.mouse.down();
  await ui.page.mouse.move(x + 13 * zoom, y - 53 * zoom, { steps: 5 });
  await ui.frame();
  await ui.page.mouse.up();
  const moved = await label.boundingBox();
  near(moved.x - box.x, 13 * zoom, 0.8);
  near(moved.y - box.y, -53 * zoom, 0.8);
  const session = await ui.page.evaluate(() => window.board.getEditorSession());
  await ui.mount(await ui.source(), { editorSession: session });
  await ui.settle();
  const world = async () => {
    const b = await label.boundingBox(),
      a = await ui.at(0, 0),
      z = (await ui.snapshot()).viewport.zoom;
    return { x: (b.x - a.x) / z, y: (b.y - a.y) / z };
  };
  const at = await world();
  await ui.mount(await ui.source());
  await ui.settle();
  near((await world()).x, at.x, 0.6);
  near((await world()).y, at.y, 0.6);
  await ui.close();
});
test(
  "22",
  "frame titles sit clear of members and nested frames move together",
  async () => {
    const ui = await open(board(nested()));
    const title = await ui.page
      .locator(".atlasweave-frame-node", { hasText: "Inner" })
      .locator("text")
      .boundingBox();
    const inner = await ui.at(0, -50);
    assert.ok(
      title.y + title.height <= inner.y + 1,
      "title is outside the box",
    );
    await ui.page.mouse.dblclick(title.x + 8, title.y + title.height / 2);
    await ui.byRole("textbox", "Shape text").waitFor();
    await ui.type("Renamed");
    await ui.key("Enter");
    assert.equal((await ui.node("inner")).label, "Renamed");
    const outer = await ui.page
      .locator(".atlasweave-frame-node", { hasText: "Outer" })
      .locator("text")
      .boundingBox();
    const zoom = (await ui.snapshot()).viewport.zoom;
    await ui.page.mouse.move(outer.x + 8, outer.y + outer.height / 2);
    await ui.page.mouse.down();
    await ui.page.mouse.move(
      outer.x + 8 + 100 * zoom,
      outer.y + outer.height / 2,
      { steps: 5 },
    );
    await ui.frame();
    await ui.page.mouse.up();
    const m = await ui.model();
    for (const id of ["outer", "inner", "a"])
      near(m.nodes.find((n) => n.id === id).position.x, 300, 8, id);
    await ui.close();
  },
);
test("23", "an idea inserts into an existing connection", async () => {
  const start = board(
    [card("a", 0, 0), card("b", 240, 0), card("c", 480, 0)],
    [
      { from: "a", to: "b", label: "then", routing: "auto", color: "#2563eb" },
      { from: "b", to: "c", routing: "auto" },
    ],
  );
  const ui = await open(start);
  await ui.click(120, 0);
  await ui.byRole("button", "Insert idea into connection").click();
  await ui.type("Current");
  await ui.key("Enter");
  const m = await ui.model();
  assert.equal(m.nodes.length, 4);
  const made = m.nodes.at(-1);
  assert.equal(made.label, "Current");
  assert.deepEqual(
    m.edges.map((e) => `${e.from}>${e.to}`).sort(),
    [`a>${made.id}`, "b>c", `${made.id}>b`].sort(),
  );
  assert.deepEqual(
    m.edges.filter((e) => e.color === "#2563eb").length,
    2,
    "the style carries to both halves",
  );
  assert.equal(m.edges.filter((e) => e.label === "then").length, 1);
  const row = [...m.nodes].sort((p, q) => p.position.x - q.position.x);
  for (let i = 1; i < row.length; i++)
    assert.ok(row[i].position.x - row[i - 1].position.x >= 200, "room is made");
  await ui.key("ControlOrMeta+z");
  assert.equal(await ui.source(), start, "one undo restores the original");
  await ui.close();
});
test("24", "a clean fan-out shares one stem", async () => {
  const ui = await open(
    board(
      [
        card("a", 0, 0),
        card("b", 400, -160),
        card("c", 400, 0),
        card("d", 400, 160),
      ],
      ["b", "c", "d"].map((to) => ({ from: "a", to, routing: "auto" })),
    ),
  );
  const paths = await ui.page
    .locator(".atlasweave-edge-line")
    .evaluateAll((els) => els.map((el) => el.getAttribute("d")));
  assert.equal(
    new Set(paths.map((d) => d.split(" L ")[0])).size,
    1,
    "one port",
  );
  const trunk = paths
    .filter((d) => d.includes("Q"))
    .map((d) => d.match(/Q ([\d.-]+)/)[1]);
  assert.equal(new Set(trunk).size, 1, "one trunk");
  await ui.close();
});
test(
  "25",
  "double-clicking a connector label edits at the pointer",
  async () => {
    const ui = await open(
      board(pair(), [
        { from: "a", to: "b", label: "leads to", routing: "auto" },
      ]),
    );
    const box = await ui.page.locator(".atlasweave-wire-label").boundingBox();
    await ui.page.mouse.dblclick(box.x + box.width - 1, box.y + box.height / 2);
    await ui.byRole("textbox", "Connection text").waitFor();
    await ui.type("!");
    await ui.key("Enter");
    assert.equal((await ui.model()).edges[0].label, "leads to!");
    await ui.close();
  },
);
test("26", "short two-way links keep separate readable tips", async () => {
  const ui = await open(
    board(
      [card("a", 0, 0), card("b", 190, 0)],
      [{ from: "a", to: "b", bidirectional: true, routing: "auto" }],
    ),
  );
  const { run, tip } = await ui.page.evaluate(() => ({
    run: document.querySelector(".atlasweave-edge-line").getTotalLength(),
    tip:
      2 *
      Number(
        document
          .querySelector(".atlasweave-wire-defs marker")
          .getAttribute("markerWidth"),
      ),
  }));
  assert.ok(tip >= 5, `tip ${tip}`);
  // The marker overhangs the end by 3 of its 10 units.
  assert.ok(tip * 0.7 * 2 <= run, `tips ${tip} on a run of ${run}`);
  await ui.close();
});
test(
  "27",
  "frame borders offer connection ports, interiors do not",
  async () => {
    const ui = await open(board(framedLabel()));
    const right = await ui.at(650, 100);
    await ui.page.mouse.move(right.x - 60, right.y);
    await ui.page.mouse.move(right.x, right.y, { steps: 3 });
    await ui.frame();
    const port = ui.page.locator("[data-port=right]");
    assert.ok(await port.isVisible());
    assert.equal(await port.getAttribute("data-owner"), "f");
    await ui.click(0, 200);
    assert.deepEqual((await ui.snapshot()).selectedNodes, ["a"]);
    await ui.close();
  },
);
test("28", "bend handles appear only where they are relevant", async () => {
  const ui = await open(
    board(
      [card("a", 0, 0), card("b", 500, 300)],
      [
        {
          from: "a",
          to: "b",
          routing: "auto",
          fromSide: "right",
          toSide: "left",
        },
      ],
    ),
  );
  await ui.click(250, 80);
  assert.equal((await ui.snapshot()).selectedEdge, 0);
  const handles = ui.page.locator(".atlasweave-edge-bend");
  const shown = () =>
    handles.evaluateAll(
      (els) =>
        els.filter((el) => Number(getComputedStyle(el).opacity) > 0.5).length,
    );
  await ui.page.mouse.move(300, 850);
  await ui.page.waitForTimeout(200);
  assert.equal(await shown(), 0, "quiet at rest");
  const count = await handles.count();
  assert.ok(count >= 2);
  const box = await handles.first().boundingBox();
  await ui.page.mouse.move(box.x + 10, box.y + 10, { steps: 3 });
  await ui.page.waitForTimeout(200);
  assert.equal(await shown(), 1, "only the nearest handle");
  await ui.page.mouse.move(300, 850);
  await handles.last().focus();
  await ui.page.waitForTimeout(200);
  assert.equal(await shown(), 1, "keyboard focus reveals its handle");
  await ui.close();
});
test("29", "one visual list picker works from the keyboard", async () => {
  const ui = await open(board([card("a", 0, 0, { label: "one\ntwo" })]));
  await ui.dblclick(0, 0);
  await ui.key("ControlOrMeta+a");
  const picker = ui.byRole("button", "List style");
  await picker.focus();
  await ui.key("Enter");
  assert.ok((await ui.page.getByRole("menuitemradio").count()) >= 4);
  await ui.key("ArrowDown");
  await ui.key("Enter");
  await ui.key("ControlOrMeta+Enter");
  assert.match((await ui.node("a")).label, /^(- |1\. |• )/m);
  await ui.close();
});
test("30", "text size scrubs as one change and accepts typing", async () => {
  const ui = await open(
    board([card("a", 0, 0, { size: { width: 320, height: 160 } })]),
  );
  await ui.dblclick(0, 0);
  const size = ui.byRole("spinbutton", "Text size");
  const box = await size.boundingBox();
  assert.equal(
    await size.evaluate((el) => getComputedStyle(el).cursor),
    "ew-resize",
  );
  await ui.page.mouse.move(box.x + 12, box.y + box.height / 2);
  await ui.page.mouse.down();
  await ui.page.mouse.move(box.x + 42, box.y + box.height / 2, { steps: 8 });
  await ui.page.mouse.up();
  const scrubbed = Number(await size.inputValue());
  assert.ok(scrubbed > 18, String(scrubbed));
  await size.fill("300");
  await size.press("Enter");
  assert.equal(await size.inputValue(), "48", "stays within the saved range");
  await ui.key("ControlOrMeta+z");
  assert.equal(Number(await size.inputValue()), scrubbed);
  await ui.key("ControlOrMeta+z");
  assert.equal(await size.inputValue(), "16", "one drag is one change");
  await ui.close();
});
test("31", "presentation order lives with the presentation", async () => {
  const ui = await open(board(pair()));
  await ui.click(0, 0);
  const order = ui.byRole("combobox", "Presentation order");
  assert.equal(
    await ui.page
      .locator(".atlasweave-context select[aria-label='Presentation order']")
      .count(),
    0,
  );
  await ui.byRole("button", "More board options").click();
  await ui.page.locator("[data-action=present]").click();
  assert.ok(await order.isVisible());
  await order.selectOption("2");
  assert.equal(
    (await ui.model()).nodes.find((n) => n.id === "a").presentationOrder,
    2,
  );
  await ui.close();
});
test("32", "frame titles are compact, exterior and uncounted", async () => {
  const ui = await open(board(framedLabel()), { counterEnabled: true });
  const text = await ui.page
    .locator(".atlasweave-frame-node text")
    .boundingBox();
  const corner = await ui.at(-250, -200);
  assert.ok(text.y + text.height <= corner.y + 1);
  near(text.x, corner.x, 24);
  await ui.page.mouse.dblclick(text.x + 6, text.y + text.height / 2);
  await ui.byRole("textbox", "Shape text").waitFor();
  assert.equal(
    await ui.page.locator(".atlasweave-character-count").isVisible(),
    false,
  );
  await ui.close();
});
test("33", "several thoughts in one card can be split", async () => {
  const ui = await open(
    board([card("a", 0, 0, { label: "First\nSecond\nThird" })]),
  );
  await ui.click(0, 0);
  await ui.byRole("button", "Split into one card per thought").click();
  const m = await ui.model();
  assert.deepEqual(
    m.nodes.map((n) => n.label),
    ["First", "Second", "Third"],
  );
  await ui.canvas();
  await ui.key("ControlOrMeta+z");
  assert.equal((await ui.model()).nodes.length, 1);
  await ui.close();
});
test("34", "alignment is chosen from labelled icons", async () => {
  const ui = await open(board([card("a", 0, 0), card("b", 30, 200)]));
  await ui.key("ControlOrMeta+a");
  await ui.canvas();
  await ui.key("ControlOrMeta+a");
  await ui.byRole("button", "Arrange selection").click();
  const item = ui.byRole("menuitem", "Align left");
  assert.ok(await item.locator("svg").count());
  assert.ok(await item.getAttribute("title"));
  await item.click();
  const m = await ui.model();
  assert.equal(m.nodes[0].position.x, m.nodes[1].position.x);
  await ui.close();
});
test("35", "click-away finishes; only a fresh double-click adds", async () => {
  const ui = await open(board([card("a", 0, 0), card("z", 900, 500)]));
  await ui.dblclick(0, 0);
  await ui.type("Done");
  assert.equal(
    await ui.page.getByRole("button", { name: "Save text" }).count(),
    0,
  );
  await ui.dblclick(400, 260);
  await ui.page.waitForTimeout(100);
  let m = await ui.model();
  assert.equal(m.nodes.length, 2, "finishing is not a new thought");
  assert.equal(m.nodes[0].label, "Done");
  await ui.page.waitForTimeout(600);
  await ui.dblclick(400, 260);
  await ui.type("New");
  await ui.key("Enter");
  m = await ui.model();
  assert.equal(m.nodes.at(-1).label, "New");
  await ui.close();
});
test("36", "every insertable shape has a discoverable shortcut", async () => {
  const ui = await open(board([card("a", 0, 0)]));
  for (const [tool, key] of [
    ["table", "b"],
    ["code", "k"],
    ["latex", "m"],
  ]) {
    await ui.canvas();
    await ui.key(key);
    const b = ui.page.locator(`[data-tool=${tool}]`);
    assert.equal(await b.getAttribute("aria-pressed"), "true", tool);
    assert.match(
      await b.getAttribute("title"),
      new RegExp(`\\(${key}\\)`, "i"),
    );
    await ui.key("Escape");
  }
  await ui.dblclick(0, 0);
  await ui.type("bkm");
  await ui.key("Enter");
  assert.equal((await ui.node("a")).label, "bkm");
  await ui.close();
});
test("37", "italic and highlight read as themselves", async () => {
  const ui = await open(board([card("a", 0, 0)]));
  await ui.dblclick(0, 0);
  const style = await ui.byRole("button", "Italic").evaluate((el) => {
    const s = getComputedStyle(el);
    return [el.textContent, s.fontStyle, s.fontFamily];
  });
  assert.equal(style[0], "I");
  assert.equal(style[1], "italic");
  assert.match(style[2], /serif/i);
  assert.equal(
    await ui.byRole("button", "Highlight").locator("svg").count(),
    1,
  );
  await ui.close();
});
test("K", "a ten-node map needs only the keyboard", async () => {
  const ui = await open(board([card("a", 0, 0, { label: "Root" })]));
  await ui.canvas();
  await ui.key("ArrowRight"); // nothing selected: picks the first idea
  const say = async (text) => {
    await ui.type(text);
    await ui.key("Enter");
  };
  for (const branch of ["One", "Two", "Three"]) {
    if (branch === "One") await ui.key("Tab");
    else await ui.key("Shift+Enter");
    await say(branch);
    await ui.key("Tab");
    await say(`${branch}.1`);
    await ui.key("Shift+Enter");
    await say(`${branch}.2`);
    await ui.key("ArrowLeft");
  }
  let m = await ui.model();
  const label = (id) => m.nodes.find((n) => n.id === id).label;
  assert.equal(m.nodes.length, 10);
  assert.deepEqual(
    m.edges.map((e) => `${label(e.from)}>${label(e.to)}`).sort(),
    [
      "One>One.1",
      "One>One.2",
      "Root>One",
      "Root>Three",
      "Root>Two",
      "Three>Three.1",
      "Three>Three.2",
      "Two>Two.1",
      "Two>Two.2",
    ],
  );
  await ui.key("ArrowLeft");
  assert.deepEqual((await ui.snapshot()).selectedNodes, ["a"]);
  await ui.key("Shift+T");
  m = await ui.model();
  for (const p of m.nodes)
    for (const q of m.nodes)
      if (p !== q)
        assert.ok(
          Math.abs(p.position.x - q.position.x) >= 160 ||
            Math.abs(p.position.y - q.position.y) >= 80,
          `${p.label} overlaps ${q.label}`,
        );
  await ui.key("Enter");
  await say("Renamed root");
  assert.equal((await ui.node("a")).label, "Renamed root");
  const saved = await ui.source();
  await ui.mount(saved);
  await ui.settle();
  assert.deepEqual(parse(await ui.source()), parse(saved));
  await ui.close();
});

const results = [];
try {
  for (const { id, name, run } of cases) {
    if (only && !only.includes(id)) continue;
    try {
      await run();
      results.push({ id, name, ok: true });
      if (report || only) console.log(`ok   ${id} ${name}`);
    } catch (error) {
      const reason = error.message
        .split("\n")
        .filter(Boolean)
        .slice(0, 24)
        .join(" ");
      results.push({ id, name, ok: false, reason });
      console.log(`FAIL ${id} ${name}\n     ${reason}`);
      if (!report && !only) throw error;
      for (const context of browser.contexts()) await context.close();
    }
  }
} finally {
  await browser.close();
  if (report) await writeFile(report, JSON.stringify(results, null, 2) + "\n");
}
const failed = results.filter((r) => !r.ok).length;
if (failed) process.exitCode = 1;
else
  console.log(
    `PASS: ${results.length} paper-speed cases covering ${new Set(results.map((r) => r.id)).size} issues.`,
  );
