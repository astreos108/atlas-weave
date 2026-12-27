import { parse as parseBoard } from "./model.js";
import { parse as parsePele, render as renderPele } from "pele";

const limits = { limit: 200000, maxEdges: 1000 };
const legacy = async () =>
  (await import("./legacy-mermaid-renderer.js")).default;

export function checkSource(source) {
  if (typeof source !== "string" || !source.trim() || source.length > 200000)
    throw new Error("Mermaid source must contain 1–200000 characters");
  if (
    /<(?:img|image)\b|@\{[^}]*\bimg\s*:|\burl\s*\(\s*['"]?https?:/i.test(source)
  )
    throw new Error("Remote/image assets are not supported in Board diagrams");
}

/** Adapt renderer identity at the SVG boundary; never rewrite saved Board source. */
export function prepareSvg(svg, model, engine) {
  svg.setAttribute("data-renderer", engine);
  if (engine !== "pele" || !model) return;
  const ids = new Set(model.nodes.map((n) => n.id));
  for (const el of svg.querySelectorAll(".pele-node[data-id]")) {
    const id = el.getAttribute("data-id");
    if (!ids.has(id)) continue;
    el.id = `flowchart-${id}-pele`;
    el.classList.add("node");
  }
  for (const [selector, name] of [
    [".pele-edges", "edgePaths"],
    [".pele-edge-label", "edgeLabels"],
    [".pele-cluster,.pele-cluster-label", "cluster"],
  ])
    for (const el of svg.querySelectorAll(selector)) el.classList.add(name);
}

export function createDiagramRenderer({
  parsePrimary = parsePele,
  renderPrimary = renderPele,
  loadFallback = legacy,
} = {}) {
  return {
    async parse(source) {
      checkSource(source);
      try {
        return parsePrimary(source, limits);
      } catch {
        return (await loadFallback()).parse(source);
      }
    },
    /** `seed` lays out boxes of known sizes in place of the source's labels. */
    async render(id, source, seed = null) {
      checkSource(source);
      const settings = {
        ...limits,
        idPrefix: id,
        responsive: false,
        autoDirection: false,
        images: false,
        links: false,
        fontFamily: "system-ui, sans-serif",
        fontSize: 16,
      };
      if (seed)
        try {
          const { source: boxes, ...sizing } = seed;
          return {
            ...renderPrimary(boxes, { ...settings, ...sizing }),
            engine: "pele",
          };
        } catch {
          // The source itself still renders; overlaps are cleared afterwards.
        }
      // AtlasWeave reprojects editable labels with its own rich text and MathJax.
      // Keep the layout seed from interpreting encoded line breaks as TeX.
      const layoutSource =
        source.includes("$$") && parseBoard(source)
          ? source.replaceAll("$$", "＄＄")
          : source;
      try {
        return {
          ...renderPrimary(layoutSource, settings),
          engine: "pele",
        };
      } catch {
        return {
          ...(await (await loadFallback()).render(id, layoutSource)),
          engine: "mermaid",
        };
      }
    },
  };
}

export default createDiagramRenderer();
