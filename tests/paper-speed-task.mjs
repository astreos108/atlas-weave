// The recorded task: build the six-box Harness Engineering diagram by hand.
// It types and drags like a person who trusts the editor, repairs whatever goes
// wrong, and counts the repairs. PAPER_SPEED_REPORT=<file> only records, which
// is how the pre-fix numbers in docs/paper-speed/LEDGER.md were produced.
// These are interaction counts, not human completion times.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { browserOptions } from "./runtime.mjs";
import { parse, serialize } from "../src/model.js";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
const report = process.env.PAPER_SPEED_REPORT;
const browser = await chromium.launch(browserOptions);
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.setDefaultTimeout(4000);
const count = {
  clicks: 0,
  drags: 0,
  keys: 0,
  lostKeystrokes: 0,
  unintendedObjects: 0,
  focusCorrections: 0,
  retries: 0,
  alignmentMoves: 0,
};
try {
  await page.goto(new URL("/session.html", base).href);
  await page.evaluate(
    async (source) => {
      document.body.innerHTML = '<div id="app"></div>';
      const { mount } = await import("/src/canvas.js");
      window.board = mount(document.querySelector("#app"), {
        source,
        title: "Harness",
        save: async () => {},
      });
    },
    serialize({ direction: "LR", nodes: [], edges: [] }),
  );
  await page.waitForTimeout(400);
  const frame = () =>
    page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
    );
  const model = async () =>
    parse(await page.evaluate(() => window.board.getSource()));
  const named = async (label) =>
    (await model()).nodes.find((n) => n.label === label);
  const at = (p) =>
    page.evaluate(({ x, y }) => {
      const { pan, zoom } = window.board.snapshot().viewport;
      const r = document
        .querySelector(".atlasweave-canvas")
        .getBoundingClientRect();
      return { x: r.left + pan.x + x * zoom, y: r.top + pan.y + y * zoom };
    }, p);
  const click = async (p) => {
    count.clicks++;
    const s = await at(p);
    await page.mouse.click(s.x, s.y);
    await frame();
  };
  const drag = async (from, to) => {
    count.drags++;
    const a = await at(from),
      b = await at(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 10 });
    await frame();
    await page.mouse.up();
    await frame();
  };
  const press = async (key) => {
    count.keys++;
    await page.keyboard.press(key);
    await frame();
  };
  /** Type into whatever should be editing, then check where the text went. */
  const say = async (text, id) => {
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
    await frame();
    const node = (await model()).nodes.find((n) => n.id === id);
    if (node?.label === text) return;
    count.lostKeystrokes += text.length;
    count.focusCorrections++;
    count.retries++;
    // Typing into the canvas may have armed tools or opened an editor.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    const s = await at(node.position);
    await page.mouse.dblclick(s.x, s.y);
    count.clicks += 2;
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
    await frame();
    assert.equal(
      (await model()).nodes.find((n) => n.id === id).label,
      text,
      "the repair works",
    );
  };
  const made = async (before) => {
    const now = await model();
    const fresh = now.nodes.filter(
      (n) => !before.nodes.some((o) => o.id === n.id),
    );
    count.unintendedObjects += Math.max(0, fresh.length - 1);
    return fresh[0];
  };
  const connect = async (a, b, side = { x: 0, y: 40 }) => {
    const before = await model();
    const from = await named(a),
      to = await named(b);
    await click(from.position);
    await drag(
      { x: from.position.x + side.x, y: from.position.y + side.y },
      // A hurried release just short of the target.
      { x: to.position.x - side.x * 1.25, y: to.position.y - side.y * 1.35 },
    );
    let now = await model();
    const extra = now.nodes.length - before.nodes.length;
    if (extra > 0) {
      count.unintendedObjects += extra;
      count.retries++;
      await press("ControlOrMeta+z");
      await click(from.position);
      await drag(
        { x: from.position.x + side.x, y: from.position.y + side.y },
        { x: to.position.x - side.x * 0.9, y: to.position.y - side.y * 0.9 },
      );
      now = await model();
    }
    assert.ok(
      now.edges.some((e) => e.from === from.id && e.to === to.id),
      `${a} connects to ${b}`,
    );
  };
  const align = async (label, want) => {
    const n = await named(label);
    if (
      Math.abs(n.position.x - want.x) < 1 &&
      Math.abs(n.position.y - want.y) < 1
    )
      return;
    count.alignmentMoves++;
    await drag(n.position, want);
  };

  /** Add a card with its shortcut; refocus the board if the key was lost. */
  const place = async (p) => {
    const before = await model();
    await press("r");
    await click(p);
    let node = await made(before);
    if (!node) {
      count.focusCorrections++;
      count.retries++;
      await press("Escape");
      await click({ x: p.x, y: p.y + 160 });
      await press("r");
      await click(p);
      node = await made(before);
    }
    return node;
  };
  const started = Date.now();
  // Past, then End as its child.
  await page.evaluate(() =>
    document.querySelector(".atlasweave-canvas").focus(),
  );
  await say("Past", (await place({ x: 0, y: 0 })).id);
  let before = await model();
  await click((await named("Past")).position);
  await press("Tab");
  await say("End", (await made(before)).id);
  // Current goes between them.
  const past = await named("Past"),
    end = await named("End");
  before = await model();
  await click({
    x: (past.position.x + end.position.x) / 2 - 20,
    y: past.position.y,
  });
  const insert = page.getByRole("button", {
    name: "Insert idea into connection",
    exact: true,
  });
  if (await insert.count()) {
    count.clicks++;
    await insert.click();
    await frame();
    await say("Current", (await made(before)).id);
  } else {
    // Without insertion: remove the link, move End away, build both halves.
    await press("Delete");
    await drag(end.position, { x: end.position.x + 240, y: end.position.y });
    await click(past.position);
    await press("Tab");
    await say("Current", (await made(before)).id);
    await connect("Current", "End", { x: 80, y: 0 });
  }
  // Three ideas below, by repeating a duplicate.
  const row = [
    ["Context", "Past"],
    ["Tools + Capabilities", "Current"],
    ["Milestones", "End"],
  ];
  const y = (await named("Past")).position.y + 200;
  const context = await place({ x: (await named("Past")).position.x, y });
  await say("Context", context.id);
  await align("Context", { x: (await named("Past")).position.x, y });
  const step =
    (await named("Current")).position.x - (await named("Past")).position.x;
  for (const [label] of row.slice(1)) {
    before = await model();
    await press("ControlOrMeta+d");
    let copy = await made(before);
    if (!copy) {
      count.focusCorrections++;
      count.retries++;
      const [id] = await page.evaluate(
        () => window.board.snapshot().selectedNodes,
      );
      await click(before.nodes.find((n) => n.id === id).position);
      await press("ControlOrMeta+d");
      copy = await made(before);
    }
    if (label === row[1][0])
      // One deliberate placement teaches the offset; the next should repeat it.
      await drag(copy.position, {
        x: (await named("Context")).position.x + step,
        y,
      });
    else if (
      Math.abs(copy.position.x - (await named("End")).position.x) > 1 ||
      Math.abs(copy.position.y - y) > 1
    ) {
      count.alignmentMoves++;
      await drag(copy.position, { x: (await named("End")).position.x, y });
    }
  }
  const blanks = (await model()).nodes
    .filter((n) => n.label === "Context")
    .sort((a, b) => a.position.x - b.position.x)
    .slice(1);
  for (const [i, blank] of blanks.entries()) {
    const now = (await model()).nodes.find((n) => n.id === blank.id);
    await click(now.position);
    const s = await at(now.position);
    count.clicks++;
    await page.mouse.dblclick(s.x, s.y);
    await say(row[i + 1][0], blank.id);
  }
  for (const [below, above] of row) await connect(above, below);
  // Clear away strays that an undo after a drag did not remove.
  const wanted = ["Past", "Current", "End", ...row.map(([label]) => label)];
  for (let attempt = 0; attempt < 12; attempt++) {
    const stray = (await model()).nodes.find((n) => !wanted.includes(n.label));
    if (!stray) break;
    count.retries++;
    await press("Escape");
    // Strays overlap the row, so reach for a corner that is still exposed.
    const corner = attempt % 2 ? -1 : 1;
    await click({
      x: stray.position.x + corner * 60,
      y: stray.position.y + corner * 25,
    });
    const [id] = await page.evaluate(
      () => window.board.snapshot().selectedNodes,
    );
    if (id === stray.id) await press("Delete");
  }
  // Frame everything.
  await page.evaluate(() =>
    document.querySelector(".atlasweave-canvas").focus(),
  );
  await press("ControlOrMeta+a");
  await press("Shift+Period");
  const m = await model();
  const elapsed = Date.now() - started;
  const f = m.nodes.find((n) => n.shape === "frame");
  const cards = m.nodes.filter((n) => n.shape !== "frame");
  if (!report) {
    assert.equal(cards.length, 6);
    assert.equal(m.edges.length, 5);
    assert.deepEqual([...f.members].sort(), cards.map((n) => n.id).sort());
  }
  const result = {
    ...count,
    straysLeft: cards.length - 6,
    scriptedMilliseconds: elapsed,
  };
  if (report) await writeFile(report, JSON.stringify(result, null, 2) + "\n");
  else
    for (const key of [
      "lostKeystrokes",
      "unintendedObjects",
      "focusCorrections",
      "retries",
      "alignmentMoves",
    ])
      assert.equal(count[key], 0, key);
  console.log("PASS: six-box task", JSON.stringify(result));
} finally {
  await browser.close();
}
