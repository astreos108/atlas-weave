// An assistant edits the open board through the bridge while a person uses it.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { browserOptions } from "./runtime.mjs";

const base = process.env.ATLASWEAVE_TEST_URL || "http://127.0.0.1:5213";
const browser = await chromium.launch(browserOptions);
const node = (id, label = id) => ({ type: "add_node", node: { id, label } });
const link = (from, to, label = "") => ({
  type: "add_edge",
  edge: { from, to, label },
});
const relabel = (id, label) => ({
  type: "update_node",
  id,
  changes: { label },
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(new URL("/session.html", base).href);
  await page.evaluate(async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const { mount } = await import("/src/canvas.js");
    const { createBoardService } = await import("/src/bridge-server.js");
    const file = { path: "Live.board", extension: "board", basename: "Live" };
    window.disk = "flowchart LR\n";
    window.guide = [];
    const view = { file };
    const app = {
      vault: {
        getName: () => "Test",
        getAbstractFileByPath: (path) => (path === file.path ? file : null),
        read: async () => window.disk,
        process: async (_, change) => (window.disk = change(window.disk)),
      },
      workspace: { getLeavesOfType: () => (view.board ? [{ view }] : []) },
    };
    window.view = view;
    window.open = () => {
      view.board = mount(document.querySelector("#app"), {
        source: window.disk.trim(),
        guide: { steps: [], done: false },
        setGuide: (state) => window.guide.push(state),
        save: async (source) => {
          if (window.failSave) throw new Error("disk is full");
          window.disk = source + "\n";
        },
      });
    };
    window.close = () => {
      view.board.destroy();
      view.board = null;
    };
    window.open();
    const hash = (text) => {
      let h = 0;
      for (const c of text) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
      return String(h);
    };
    window.call = createBoardService(
      app,
      { settings: { bridgeEnabled: true } },
      hash,
    );
  });
  const call = (name, args = {}) =>
    page.evaluate(
      ([name, args]) =>
        window.call(name, { path: "Live.board", ...args }).then(
          (result) => ({ result }),
          (error) => ({ error: error.message }),
        ),
      [name, args],
    );
  let revision = (await call("board_read")).result.revision;
  const draw = async (...operations) => {
    const answer = await call("board_apply", {
      expectedRevision: revision,
      brief: true,
      operations,
    });
    if (answer.result) revision = answer.result.revision;
    return answer;
  };
  const shape = (id) => page.locator(`[id^="flowchart-${id}-"]`);
  const center = async (id) => {
    const b = await shape(id).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const view = () =>
    page.locator(".atlasweave-transform").getAttribute("style");
  const disk = () => page.evaluate(() => window.disk);
  const canvas = page.locator(".atlasweave-canvas");
  const editor = page.locator(".atlasweave-live-surface");
  const settle = () => page.waitForTimeout(450);

  // Drawing on an empty board: everything stays in view and nothing remounts.
  await draw(node("root", "Trip"));
  await page.evaluate(() => {
    window.svg = document.querySelector(".atlasweave-diagram svg");
  });
  for (const [from, to] of [
    ["root", "food"],
    ["root", "hotel"],
    ["food", "lunch"],
    ["lunch", "market"],
    ["market", "stalls"],
  ]) {
    const { result } = await draw(node(to), link(from, to, "then"));
    assert.deepEqual(result.changes.added, [to]);
    assert.equal(result.source, undefined, "a brief answer has no source");
    assert.deepEqual(result.overlaps, []);
  }
  await settle();
  const frame = await canvas.boundingBox();
  for (const id of ["root", "hotel", "stalls"]) {
    const b = await shape(id).boundingBox();
    assert.ok(b.x >= frame.x && b.x + b.width <= frame.x + frame.width, id);
  }
  assert.ok(await page.evaluate(() => window.svg.isConnected));
  assert.match(await disk(), /stalls/, "the answer comes after the save");
  assert.match(
    await page.locator(".atlasweave-status").textContent(),
    /Assistant added/,
  );
  assert.deepEqual(
    await page.evaluate(() => window.guide),
    [],
    "the guide is for what the person does",
  );

  // A person who works on the board keeps the view they have.
  await page.mouse.click(600, 700);
  const before = await view();
  await draw(node("cafe"), link("stalls", "cafe"));
  await settle();
  assert.equal(await view(), before);
  await page.locator("[data-action=fit]").last().click();
  await settle();
  // So does a person who moved it.
  await page.mouse.move(600, 700);
  await page.mouse.wheel(0, 40);
  let kept = await view();
  await draw(node("far"), link("stalls", "far"));
  await settle();
  assert.equal(await view(), kept);

  // Typing goes on: same element, focus, caret, text undo and list of tools.
  let at = await center("hotel");
  await page.mouse.dblclick(at.x, at.y);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Hotel by the ");
  await editor.evaluate((el) => (window.surface = el));
  kept = await view();
  const typing = page.keyboard.type("old harbour", { delay: 25 });
  await draw(node("pool"), link("hotel", "pool"));
  await draw(node("bar"), link("hotel", "bar"));
  await typing;
  assert.equal(await editor.innerText(), "Hotel by the old harbour");
  assert.ok(await editor.evaluate((el) => el === window.surface));
  assert.equal(await view(), kept);
  assert.match((await draw(relabel("hotel", "No"))).error, /typing there/);
  assert.match(
    (await draw({ type: "remove_node", id: "hotel" })).error,
    /typing there/,
  );
  const reading = (await call("board_read")).result;
  assert.equal(reading.selection.editing.node, "hotel");
  assert.ok(await editor.isVisible(), "reading does not end typing");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  assert.match(await disk(), /Hotel by the old harbour/);
  assert.match(await disk(), /bar/);

  // A connection label too, also when connections before it disappear.
  await page.locator(".atlasweave-wire-label").last().dblclick();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("finally");
  const { model } = (await call("board_read")).result;
  const index = (to) => model.edges.findIndex((e) => e.to === to);
  assert.ok(index("food") < index("stalls"));
  const { result: late } = await draw({
    type: "remove_edge",
    index: index("food"),
  });
  assert.ok(late.mergedWith.updated.hotel.includes("label"));
  await page.keyboard.type(" there");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  const edges = (await call("board_read")).result.model.edges;
  assert.equal(edges.find((e) => e.to === "stalls").label, "finally there");

  // A drag finishes first, and both changes stay.
  await canvas.press("Escape");
  await page.locator("[data-action=fit]").last().click();
  await settle();
  at = await center("root");
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 30, at.y - 60, { steps: 4 });
  let finished = false;
  const during = draw(node("bags"), link("root", "bags")).then((answer) => {
    finished = true;
    return answer;
  });
  await page.waitForTimeout(250);
  assert.equal(finished, false);
  await page.mouse.up();
  assert.ok((await during).result.mergedWith.updated.root.includes("position"));

  // Selection survives, and one undo takes back one assistant edit.
  await canvas.press("Escape");
  at = await center("food");
  await page.mouse.click(at.x, at.y);
  await draw(node("u1"), node("u2"), link("bags", "u1"), link("bags", "u2"));
  assert.deepEqual((await call("board_read")).result.selection.selectedNodes, [
    "food",
  ]);
  await canvas.press("ControlOrMeta+z");
  assert.equal(await shape("u1").count(), 0);
  assert.equal(await shape("u2").count(), 0);
  assert.equal(await shape("bags").count(), 1);

  // Undo in a brand new card never takes back someone else's edit.
  await canvas.press("Escape");
  await canvas.press("r");
  await page.mouse.click(300, 720);
  await editor.waitFor();
  revision = (await call("board_read")).result.revision;
  await draw(node("other"));
  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForTimeout(100);
  assert.equal(await shape("other").count(), 1);

  // Waiting returns as soon as the person does something.
  await canvas.press("Escape");
  revision = (await call("board_read")).result.revision;
  await page.locator("[data-action=fit]").last().click();
  await settle();
  const waiting = call("board_wait_for_change", { revision, seconds: 10 });
  at = await center("other");
  await page.mouse.click(at.x, at.y);
  await canvas.press("Delete");
  const seen = (await waiting).result;
  assert.equal(seen.changed, true);
  assert.deepEqual(seen.changes.removed, ["other"]);
  revision = seen.revision;
  assert.equal(
    (await call("board_wait_for_change", { revision, seconds: 1 })).result
      .changed,
    false,
  );

  assert.match(
    (
      await call("board_replace_source", {
        expectedRevision: revision,
        source: " ",
      })
    ).error,
    /must contain/,
  );

  // A failed save is reported and the drawing stays on the board.
  await page.evaluate(() => (window.failSave = true));
  assert.match((await draw(node("unsaved"))).error, /disk is full/);
  assert.equal(await shape("unsaved").count(), 1);
  await page.evaluate(() => (window.failSave = false));
  await canvas.press("Escape");
  await canvas.press("ControlOrMeta+z");
  await page.waitForTimeout(100);

  // A closed board still accepts edits, straight to the file.
  await page.evaluate(() => window.close());
  revision = (await call("board_read")).result.revision;
  assert.deepEqual(
    (await draw(node("closed"), link("root", "closed"))).result.overlaps,
    [],
  );
  assert.match(await disk(), /closed/);
  await page.evaluate(() => window.open());
  await shape("closed").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: an assistant draws live while a person types, drags, selects, undoes and closes the board.",
  );
} finally {
  await browser.close();
}
