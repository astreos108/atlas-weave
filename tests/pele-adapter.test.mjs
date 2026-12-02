import test from "node:test";
import assert from "node:assert/strict";
import renderer, {
  prepareSvg,
  createDiagramRenderer,
} from "../src/mermaid-renderer.js";
import { parse, serialize } from "../src/model.js";

test("Pele renders the layout seed without rewriting saved Board metadata", async () => {
  const source = serialize({
    direction: "LR",
    nodes: [
      {
        id: "a",
        label: "**Idea**\n[[Source#^block|Read]]",
        shape: "rect",
        fill: "#ffffff",
        stroke: "#7956d9",
        position: { x: 100, y: 200 },
        size: { width: 260, height: 120 },
      },
      {
        id: "b",
        label: "$x^2$",
        shape: "text",
        textWrap: true,
        position: { x: 450, y: 200 },
        size: { width: 200, height: 48 },
        fill: "#ffffff",
        stroke: "#7956d9",
      },
    ],
    edges: [
      {
        from: "a",
        to: "b",
        label: "supports",
        routing: "orthogonal",
        waypoints: [
          { x: 300, y: 200 },
          { x: 300, y: 250 },
        ],
      },
    ],
  });
  const before = parse(source);
  const result = await renderer.render("test-one", source);
  assert.equal(result.engine, "pele");
  assert.match(result.svg, /pele-node/);
  assert.deepEqual(parse(source), before);
  assert.equal(serialize(before), source);
});
test("SVG identity translation only exposes known editable nodes", () => {
  const node = (id) => ({
    id: "",
    attrs: { "data-id": id },
    classList: {
      add(c) {
        this.value = c;
      },
    },
    getAttribute(k) {
      return this.attrs[k];
    },
  });
  const a = node("a-b"),
    unknown = node("other");
  const svg = {
    setAttribute(k, v) {
      this[k] = v;
    },
    querySelectorAll(s) {
      return s === ".pele-node[data-id]" ? [a, unknown] : [];
    },
  };
  prepareSvg(svg, { nodes: [{ id: "a-b" }] }, "pele");
  assert.equal(a.id, "flowchart-a-b-pele");
  assert.equal(a.classList.value, "node");
  assert.equal(unknown.id, "");
  assert.equal(svg["data-renderer"], "pele");
});
test("image-bearing source remains rejected before either renderer", async () => {
  await assert.rejects(
    renderer.render(
      "safe",
      'flowchart LR\nA@{img: "https://example.com/x.png"}',
    ),
    /Remote\/image/,
  );
});

test("unsupported primary syntax uses the compatibility renderer", async () => {
  const calls = [];
  const adapter = createDiagramRenderer({
    parsePrimary() {
      throw new Error("unsupported");
    },
    renderPrimary() {
      throw new Error("unsupported");
    },
    async loadFallback() {
      return {
        parse(source) {
          calls.push(source);
          return { diagramType: "legacy" };
        },
        render(id, source) {
          calls.push([id, source]);
          return { svg: "<svg/>" };
        },
      };
    },
  });
  const source = "flowchart LR\nA --> B";
  assert.deepEqual(await adapter.parse(source), { diagramType: "legacy" });
  assert.deepEqual(await adapter.render("fallback", source), {
    svg: "<svg/>",
    engine: "mermaid",
  });
  assert.deepEqual(calls, [source, ["fallback", source]]);
});
