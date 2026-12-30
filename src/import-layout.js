import { inlineRuns, richLines } from "./text-format.js";
/**
 * Mermaid sizes boxes for its own font and padding, so taking its geometry as
 * is cuts text off. Size the editable cards first, then let the same layout
 * engine place boxes of exactly those sizes. No DOM: text is measured by the
 * caller.
 */
const LINE = 23;
const CARD = { min: 160, max: 280, height: 80 };
const DECISION = { max: 320, text: 0.45 };
const up = (value, step = 20) => Math.ceil(value / step) * step;

/** One width for every card, and a height that shows all of its text. */
export function importedSizes(nodes, measure, resolveTitle) {
  const boxes = nodes.filter((n) => !n.size && n.shape !== "frame" && !n.card);
  const natural = (n) =>
    Math.max(
      0,
      ...n.label
        .split("\n")
        .map((line) =>
          inlineRuns(line, resolveTitle).reduce(
            (sum, run) => sum + measure(run.text, run),
            0,
          ),
        ),
    );
  const clamp = (value, max) => Math.max(CARD.min, Math.min(max, value));
  const shared = clamp(
    up(
      Math.max(
        0,
        ...boxes.filter((n) => n.shape !== "diamond").map((n) => natural(n)),
      ) + 34,
    ),
    CARD.max,
  );
  const sizes = new Map();
  for (const n of nodes) {
    if (n.size) sizes.set(n.id, { ...n.size });
    if (!boxes.includes(n)) continue;
    const decision = n.shape === "diamond";
    const width = decision
      ? Math.max(shared, clamp(up(natural(n) / DECISION.text), DECISION.max))
      : shared;
    const text =
      richLines(
        n.label,
        decision ? width * DECISION.text : width - 32,
        measure,
        resolveTitle,
      ).length * LINE;
    sizes.set(n.id, {
      width,
      height: Math.max(
        CARD.height,
        up(decision ? Math.max(text + 60, text / 0.55) : text + 28),
      ),
    });
  }
  return sizes;
}

const PAD_X = 36,
  PAD_Y = 28,
  ROW = 20;
const token = (width) => `w${Math.max(1, Math.round(width - PAD_X))}`;
/**
 * The same flowchart with each label replaced by one that measures like its
 * card. Node, edge and group order are kept, so the arrangement is Mermaid's.
 */
export function layoutSeed(model, sizes, measure) {
  const groups = model.nodes.filter((n) => n.shape === "frame");
  const inside = new Set(groups.flatMap((g) => g.members));
  const box = (n) => {
    const { width, height } = sizes.get(n.id);
    const rows = Math.max(1, Math.ceil((height - PAD_Y) / ROW));
    return `${n.id}["${[token(width), ...Array(rows - 1).fill("x")].join("<br/>")}"]`;
  };
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const emit = (n) =>
    n.shape === "frame"
      ? [
          `subgraph ${n.id}["${token(160)}"]`,
          ...n.members.flatMap((id) => emit(byId.get(id))),
          "end",
        ]
      : [box(n)];
  const label = (text) =>
    text ? `|"${text.replace(/["|\n]/g, " ").trim() || "x"}"|` : "";
  return {
    source: [
      `flowchart ${model.direction}`,
      ...model.nodes.filter((n) => !inside.has(n.id)).flatMap(emit),
      ...model.edges.map((e) => `${e.from} -->${label(e.label)} ${e.to}`),
    ].join("\n"),
    measurer: {
      width(text, size) {
        const sized = /^w(\d+)$/.exec(text);
        return sized ? Number(sized[1]) : (measure(text, {}) * size) / 16;
      },
    },
    config: { flowchart: { nodeSpacing: 60, rankSpacing: 90 } },
  };
}

/** Uniform growth keeps rows, columns and order while clearing overlaps. */
export function spreadApart(boxes, gap = 40) {
  let factor = 1;
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1)) {
      const dx = Math.abs(a.x - b.x),
        dy = Math.abs(a.y - b.y),
        w = (a.width + b.width) / 2 + gap,
        h = (a.height + b.height) / 2 + gap;
      if (dx >= w || dy >= h || (!dx && !dy)) continue;
      factor = Math.max(factor, Math.min(dx ? w / dx : 8, dy ? h / dy : 8));
    }
  return Math.min(8, factor);
}
