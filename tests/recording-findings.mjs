// One case per finding from the December 2026 screen recordings; the ids match
// docs/paper-speed/RECORDINGS.md. RECORDING_ONLY=5,6 runs some of them, and
// RECORDING_ALL=1 keeps going after a failure (used to record the baseline).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { board, browser, card, near, open } from "./board-ui.mjs";

const only = process.env.RECORDING_ONLY?.split(",");
const keepGoing = !!process.env.RECORDING_ALL;
const plan = await readFile(
  new URL("fixtures/branching-plan.mmd", import.meta.url),
  "utf8",
);
const cases = [];
const test = (id, name, run) => cases.push({ id, name, run });
const LONG = "A longer thought that wraps over a few lines";
const roomy = (extra = {}) =>
  card("a", 0, 0, {
    label: LONG,
    size: { width: 280, height: 160 },
    ...extra,
  });
const editing = (ui) =>
  ui.page.evaluate(
    () =>
      !!document.querySelector(".atlasweave-node-editor") &&
      document.activeElement.classList.contains("atlasweave-node-editor"),
  );

test("5", "a press in a card's padding keeps editing", async () => {
  for (const shape of ["rect", "diamond", "round"])
    for (const [x, y] of [
      [128, -68],
      [-130, 0],
      [0, 72],
      [60, -66],
    ]) {
      const ui = await open(board([roomy({ shape }), card("z", 700, 400)]));
      await ui.dblclick(0, 0);
      assert.ok(await editing(ui), "editing started");
      await ui.page.waitForTimeout(500);
      await ui.click(x, y);
      assert.ok(await editing(ui), `${shape} still editing after ${x},${y}`);
      await ui.type("!");
      await ui.key("Enter");
      const m = await ui.model();
      assert.equal(m.nodes[0].label.length, LONG.length + 1, "typed into it");
      assert.equal(m.nodes.length, 2);
      assert.deepEqual(m.nodes[0].size, { width: 280, height: 160 });
      assert.deepEqual(ui.errors, []);
      await ui.close();
    }
});
test("5", "padding presses place the caret where they point", async () => {
  const ui = await open(
    board([roomy({ label: "first line\nsecond line" }), card("z", 700, 400)]),
  );
  await ui.dblclick(0, 0);
  await ui.page.waitForTimeout(500);
  await ui.click(-130, -60);
  await ui.type("<");
  await ui.click(130, 60);
  await ui.type(">");
  // A second press right after the first is a double-click, not an exit.
  await ui.dblclick(128, -68);
  assert.ok(await editing(ui));
  await ui.key("Enter");
  assert.equal((await ui.model()).nodes[0].label, "<first line\nsecond line>");
  await ui.close();
});
test("5", "dragging from the padding selects text", async () => {
  const ui = await open(
    board([roomy({ label: "one two" }), card("z", 700, 400)]),
  );
  await ui.dblclick(0, 0);
  await ui.page.waitForTimeout(500);
  await ui.drag([-130, -50], [130, 50]);
  assert.ok(await editing(ui));
  await ui.type("new");
  await ui.key("Enter");
  assert.equal((await ui.model()).nodes[0].label, "new");
  await ui.close();
});
test("5", "a press outside the card still finishes editing", async () => {
  const ui = await open(board([roomy(), card("z", 700, 400)]));
  await ui.dblclick(0, 0);
  await ui.type("done");
  await ui.click(400, -100);
  assert.equal(await editing(ui), false);
  assert.equal((await ui.model()).nodes[0].label, "done");
  await ui.close();
});
test(
  "6",
  "double-clicks in a tight gap or beside a line add nothing",
  async () => {
    const ui = await open(
      board(
        [card("a", 0, 0), card("b", 220, 0), card("c", 0, 400)],
        [{ from: "a", to: "c", routing: "auto" }],
      ),
    );
    for (const [x, y] of [
      [110, 0],
      [16, 200],
      [110, 70],
    ]) {
      await ui.dblclick(x, y);
      assert.equal((await ui.model()).nodes.length, 3, `${x},${y}`);
      assert.match(await ui.status(), /No room/);
    }
    await ui.dblclick(400, 260);
    await ui.type("wanted");
    await ui.key("Enter");
    assert.equal((await ui.model()).nodes.at(-1).label, "wanted");
    await ui.close();
  },
);
test("6", "a line let go beside its own card adds nothing", async () => {
  const ui = await open(
    board([card("a", 0, 0), card("b", 400, 0), card("c", 0, 130)]),
  );
  const drop = async (to) => {
    await ui.click(0, 0);
    await ui.drag([80, 0], to);
    const m = await ui.model();
    return [m.nodes.length, m.edges.length];
  };
  for (const to of [
    [86, 2],
    [100, 10],
    [112, -20],
  ])
    assert.deepEqual(await drop(to), [3, 0], String(to));
  // A close neighbour still connects, and open space still gets a card.
  assert.deepEqual(await drop([40, 72]), [3, 1]);
  assert.deepEqual(await drop([220, -260]), [4, 2]);
  await ui.close();
});
test("4", "a selection box survives losing the pointer or window", async () => {
  for (const type of ["blur", "lostpointercapture", "pointercancel"]) {
    const ui = await open(board([card("a", 0, 0), card("b", 400, 200)]));
    await ui.drag([-120, -90], [520, 280], {
      release: false,
      hold: () =>
        ui.page.evaluate((type) => {
          const canvas = document.querySelector(".atlasweave-canvas");
          if (type === "blur") window.dispatchEvent(new Event("blur"));
          else
            canvas.dispatchEvent(
              new PointerEvent(type, { bubbles: true, pointerId: 1 }),
            );
        }, type),
    });
    await ui.page.mouse.up();
    assert.deepEqual(
      (await ui.snapshot()).selectedNodes.sort(),
      ["a", "b"],
      type,
    );
    await ui.close();
  }
});
test(
  "4",
  "a box around a whole imported board selects it at once",
  async () => {
    const ui = await open("flowchart LR\n");
    await ui.paste(plan);
    await ui.page.waitForTimeout(500);
    await ui.key("Escape");
    await ui.page.locator(".atlasweave-percent").click();
    await ui.page.waitForTimeout(400);
    await ui.page.mouse.move(90, 60);
    await ui.page.mouse.down();
    await ui.page.mouse.move(1390, 880, { steps: 12 });
    await ui.page.mouse.up();
    assert.equal((await ui.snapshot()).selectedNodes.length, 34);
    await ui.close();
  },
);

/** Drawn lines sampled in world units, with their bends and hops. */
const lines = (ui) =>
  ui.page.evaluate(() =>
    [...document.querySelectorAll("[data-edge] .atlasweave-edge-line")].map(
      (path) => {
        const length = path.getTotalLength(),
          points = [];
        for (let at = 0; at <= length; at += 4) {
          const p = path.getPointAtLength(at);
          points.push({ x: p.x, y: p.y });
        }
        const end = path.getPointAtLength(length);
        points.push({ x: end.x, y: end.y });
        return { d: path.getAttribute("d"), points, length };
      },
    ),
  );
/** Bends turn from one axis to the other; hops leave and return to a line. */
const curves = (d) => {
  const n = [...d.matchAll(/L (\S+) (\S+) Q (\S+) (\S+) (\S+) (\S+)/g)].map(
    (m) => m.slice(1).map(Number),
  );
  const hops = n.filter(
    ([x, y, , , x2, y2]) => Math.abs(x - x2) < 0.01 || Math.abs(y - y2) < 0.01,
  ).length;
  return { hops, bends: n.length - hops };
};
const inside = (p, n, pad = -4) =>
  Math.abs(p.x - n.position.x) < n.size.width / 2 + pad &&
  Math.abs(p.y - n.position.y) < n.size.height / 2 + pad;

test("2", "imported line breaks become lines; all text is shown", async () => {
  const ui = await open("flowchart LR\n");
  await ui.paste(plan);
  await ui.page.waitForTimeout(500);
  const drawn = await ui.page.locator(".atlasweave-diagram").textContent();
  assert.doesNotMatch(drawn, /<br/i);
  assert.equal(await ui.page.locator(".atlasweave-text-truncated").count(), 0);
  const m = await ui.model();
  assert.equal(m.nodes.length, 34);
  assert.ok(m.nodes.some((n) => n.label.includes("\n")));
  await ui.close();
});
const clearPlan = async (ui) => {
  await ui.page.waitForTimeout(500);
  const m = await ui.model(),
    drawn = await lines(ui);
  drawn.forEach(({ points }, i) => {
    for (const n of m.nodes)
      if (n.shape === "rect")
        assert.ok(
          !points.some((p) => inside(p, n)),
          `${m.edges[i].from}-${m.edges[i].to} runs behind ${n.id}`,
        );
  });
  const bends = drawn.reduce((sum, { d }) => sum + curves(d).bends, 0);
  assert.ok(bends <= drawn.length * 2, `${bends} bends`);
};
test("1", "a pasted plan has no line through a card", async () => {
  const ui = await open("flowchart LR\n");
  await ui.paste(plan);
  await clearPlan(ui);
  await ui.close();
});
test(
  "1",
  "an opened plan has no line through a card, also once edited",
  async () => {
    const ui = await open(plan);
    // The first change writes places and routing into the source.
    const at = await ui.page.locator(".node").first().boundingBox(),
      x = at.x + at.width / 2;
    await ui.page.mouse.move(x, at.y + at.height / 2);
    await ui.page.mouse.down();
    await ui.page.mouse.move(x, at.y, { steps: 6 });
    await ui.page.mouse.up();
    await clearPlan(ui);
    await ui.close();
  },
);
test("1", "a card in the middle of a straight line is passed", async () => {
  for (const [b, c] of [
    [
      [700, 0],
      [350, 0],
    ],
    [
      [0, 700],
      [0, 350],
    ],
  ]) {
    const ui = await open(
      board(
        [card("a", 0, 0), card("b", ...b), card("c", ...c)],
        [{ from: "a", to: "b", routing: "auto" }],
      ),
    );
    const blocker = await ui.node("c"),
      [{ points }] = await lines(ui);
    assert.ok(!points.some((p) => inside(p, blocker, 8)));
    await ui.close();
  }
});
test("7", "almost aligned cards get a straight line", async () => {
  for (const [x, y] of [
    [400, 18],
    [14, 300],
  ]) {
    const ui = await open(
      board(
        [card("a", 0, 0), card("b", x, y)],
        [{ from: "a", to: "b", routing: "auto" }],
      ),
    );
    assert.equal(curves((await lines(ui))[0].d).bends, 0);
    await ui.close();
  }
});
test("8", "a connection lands exactly where its preview was", async () => {
  // One plain target, one with a card in the way, one already busy.
  for (const [extra, edges] of [
    [[], []],
    [[card("c", 300, 60)], []],
    [[card("c", 600, 500)], [{ from: "c", to: "b", routing: "auto" }]],
    [[card("c", 0, 400)], [{ from: "a", to: "c", routing: "auto" }]],
  ]) {
    const ui = await open(
      board([card("a", 0, 0), card("b", 600, 160), ...extra], edges),
    );
    await ui.click(0, 0);
    const port = ui.byRole("button", "Drag right connection handle");
    const b = await port.boundingBox(),
      to = await ui.at(600, 160);
    await ui.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await ui.page.mouse.down();
    await ui.page.mouse.move(to.x, to.y, { steps: 8 });
    await ui.frame();
    const preview = await ui.page
      .locator(".atlasweave-preview-line")
      .getAttribute("d");
    await ui.page.mouse.up();
    await ui.page.waitForTimeout(350);
    const first = (await lines(ui)).at(-1).d;
    await ui.page.waitForTimeout(500);
    assert.equal((await lines(ui)).at(-1).d, first, "nothing moves later");
    assert.equal(curves(preview).bends, curves(first).bends, "same bends");
    const m = await ui.model();
    assert.equal(m.edges.length, edges.length + 1);
    await ui.close();
  }
});
test("9", "lines in and out of a card stay apart", async () => {
  const ui = await open(
    board(
      [card("a", 0, 0), card("b", 400, 0), card("c", 400, 240)],
      [
        { from: "a", to: "b", routing: "auto" },
        { from: "c", to: "a", routing: "auto" },
      ],
    ),
  );
  const [out, back] = await lines(ui),
    start = out.points[0],
    end = back.points.at(-1);
  assert.ok(
    Math.hypot(start.x - end.x, start.y - end.y) >= 24,
    "arrow in and line out are visibly separate",
  );
  await ui.close();
});
test("10", "branches share one stem, labelled or not, both ways", async () => {
  for (const reverse of [false, true])
    for (const label of ["", "why"]) {
      const ends = ["b", "c", "d"].map((id) =>
        reverse
          ? { from: id, to: "a", routing: "auto", label }
          : { from: "a", to: id, routing: "auto", label },
      );
      const ui = await open(
        board(
          [
            card("a", 0, 0),
            card("b", 400, -160),
            card("c", 400, 0),
            card("d", 400, 160),
          ],
          ends,
        ),
      );
      const shared = (await lines(ui)).map(({ points }) =>
        reverse ? points.at(-1) : points[0],
      );
      for (const p of shared) {
        near(p.x, shared[0].x);
        near(p.y, shared[0].y);
      }
      await ui.close();
    }
});
test(
  "11",
  "every crossing has one hop, whichever line came first",
  async () => {
    const nodes = [
      card("a", 0, 200),
      card("b", 600, 200),
      card("c", 300, 0),
      card("d", 300, 400),
    ];
    const edges = [
      {
        from: "a",
        to: "b",
        routing: "auto",
        fromSide: "right",
        toSide: "left",
      },
      {
        from: "c",
        to: "d",
        routing: "auto",
        fromSide: "bottom",
        toSide: "top",
      },
    ];
    for (const order of [edges, [...edges].reverse()]) {
      const ui = await open(board(nodes, order));
      const hops = (await lines(ui)).map(({ d }) => curves(d).hops);
      assert.equal(hops[0] + hops[1], 1);
      await ui.close();
    }
  },
);
test("12", "a moved label follows its own line", async () => {
  const ui = await open(
    board(
      [card("a", 0, 0), card("b", 500, 0), card("c", 500, 300)],
      [
        { from: "a", to: "b", routing: "auto", label: "first" },
        { from: "a", to: "c", routing: "auto", label: "second" },
      ],
    ),
  );
  const gap = async (i) => {
    const box = await ui.page
      .locator(`[data-edge="${i}"] .atlasweave-edge-label-bg`)
      .evaluate((el) => {
        const b = el.getBBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      });
    const all = (await lines(ui)).map(({ points }) =>
      Math.min(...points.map((p) => Math.hypot(p.x - box.x, p.y - box.y))),
    );
    return { own: all[i], other: all[1 - i] };
  };
  for (const i of [0, 1]) {
    const g = await gap(i);
    assert.ok(g.own < 20 && g.own < g.other, JSON.stringify(g));
  }
  const label = ui.page.locator('[data-edge="1"] .atlasweave-edge-label-bg'),
    b = await label.boundingBox();
  await ui.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await ui.page.mouse.down();
  await ui.page.mouse.move(b.x + b.width / 2 + 24, b.y + b.height / 2 + 10, {
    steps: 6,
  });
  await ui.page.mouse.up();
  await ui.page.waitForTimeout(300);
  const saved = (await ui.model()).edges[1];
  assert.ok(saved.labelAt >= 0 && saved.labelAt <= 1);
  const before = await gap(1);
  await ui.canvas();
  await ui.drag([500, 300], [240, 420]);
  await ui.page.waitForTimeout(300);
  const after = await gap(1);
  assert.ok(after.own < before.own + 12, `${before.own} then ${after.own}`);
  await ui.close();
});
test("13", "three cards in a row show and snap to equal gaps", async () => {
  const ui = await open(
    board([card("a", 0, 0), card("b", 700, 0), card("c", 330, 260)]),
  );
  let shown;
  await ui.drag([330, 260], [347, 0], {
    hold: async () => {
      shown = await ui.page
        .locator(".atlasweave-guide-distance")
        .allTextContents();
    },
  });
  near((await ui.node("c")).position.x, 350);
  assert.deepEqual(shown, ["190", "190"]);
  await ui.close();
  // Far from equal: the two distances still show.
  const uneven = await open(
    board([card("a", 0, 0), card("b", 700, 0), card("c", 330, 260)]),
  );
  await uneven.drag([330, 260], [280, 0], {
    hold: async () => {
      shown = await uneven.page
        .locator(".atlasweave-guide-distance")
        .allTextContents();
    },
  });
  assert.equal(shown.length, 2);
  assert.notEqual(shown[0], shown[1]);
  await uneven.close();
});
test("14", "mixed cards get one width or size in one step", async () => {
  const nodes = [
    card("a", 0, 0),
    card("b", 0, 200, { size: { width: 620, height: 80 }, label: LONG }),
    card("c", 0, 400, { size: { width: 200, height: 140 } }),
  ];
  for (const [name, one] of [
    ["Same width", false],
    ["Same size", true],
  ]) {
    const ui = await open(board(nodes));
    await ui.canvas();
    await ui.key("ControlOrMeta+a");
    await ui.byRole("button", "Arrange selection").click();
    await ui.byRole("menuitem", name).click();
    await ui.page.waitForTimeout(250);
    const sizes = (await ui.model()).nodes.map((n) => n.size);
    for (const s of sizes) assert.equal(s.width, 200);
    if (one) for (const s of sizes) assert.equal(s.height, sizes[0].height);
    assert.equal(
      await ui.page.locator(".atlasweave-text-truncated").count(),
      0,
    );
    await ui.key("ControlOrMeta+z");
    assert.equal((await ui.node("b")).size.width, 620, "one undo");
    await ui.close();
  }
});
test("15", "moving a card says when other lines reroute", async () => {
  const ui = await open(
    board(
      [card("a", 0, 0), card("b", 700, 0), card("c", 350, 300)],
      [{ from: "a", to: "b", routing: "auto" }],
    ),
  );
  await ui.drag([350, 300], [350, 48]);
  assert.match(await ui.status(), /1 other line rerouted/);
  await ui.close();
});
test("16", "tools show their shortcut without hovering", async () => {
  const ui = await open(board([card("a", 0, 0)]));
  for (const [tool, key] of [
    ["select", "V"],
    ["rect", "R"],
    ["text", "T"],
  ]) {
    const shown = await ui.page
      .locator(`.atlasweave-toolbar [data-tool=${tool}]`)
      .evaluate((el) => getComputedStyle(el, "::after").content);
    assert.equal(shown, `"${key}"`, tool);
  }
  await ui.close();
});
test("17", "Highlight has no stray underline", async () => {
  const ui = await open(board([card("a", 0, 0)]));
  await ui.dblclick(0, 0);
  const width = await ui
    .byRole("button", "Highlight")
    .evaluate((el) => getComputedStyle(el).borderBottomWidth);
  assert.ok(parseFloat(width) <= 1, width);
  await ui.close();
});

let passed = 0,
  failed = 0;
try {
  for (const { id, name, run } of cases) {
    if (only && !only.includes(id)) continue;
    try {
      await run();
      passed++;
      if (only || keepGoing) console.log(`ok   ${id} ${name}`);
    } catch (error) {
      failed++;
      const lines = error.message.split("\n").filter(Boolean).slice(0, 12);
      console.log(`FAIL ${id} ${name}\n     ${lines.join(" ")}`);
      if (!keepGoing) throw error;
      for (const context of browser.contexts()) await context.close();
    }
  }
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
else console.log(`PASS: ${passed} recording findings cases.`);
