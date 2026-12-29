import { annotationSize } from "./domain/text-annotation.js";
import { cardContent } from "./content-card.js";
import { frameOwners, FRAME_TITLE_SPACE } from "./domain/board-actions.js";
/*! @license Heroicons Link, MIT, Copyright (c) Tailwind Labs, Inc.
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { applyConnectorColor, shapeInk } from "./appearance.js";
import { importedSizes, layoutSeed, spreadApart } from "./import-layout.js";
import { mathLabel } from "./math-text.js";
import { richLines, inlineRuns } from "./text-format.js";
import {
  insetEndpoints,
  tipLength,
  connectorPath,
  planConnectors,
  stemEnds,
} from "./connector-projection.js";
import {
  labelAnchor,
  labelBox,
  labelTether,
  placeLabel,
} from "./connector-labels.js";
/** Wider than this, a line of text is harder to read than a taller card. */
const FIT_WIDTH = 320;
const LEADER_DISTANCE = 14;
const NS = "http://www.w3.org/2000/svg";
const point = (matrix, x, y) => new DOMPoint(x, y).matrixTransform(matrix);
const svgElement = (tag, attrs = {}, doc) => {
  const el = doc.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};
export function wrapText(text, width, measure = (s) => s.length * 8) {
  const lines = [];
  for (const paragraph of String(text).split("\n")) {
    if (!paragraph) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (line && measure(`${line} ${word}`) > width) {
        lines.push(line);
        line = "";
      }
      if (measure(word) > width) {
        for (const char of Array.from(word)) {
          if (line && measure(line + char) > width) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      } else line += (line ? " " : "") + word;
    }
    lines.push(line);
  }
  return lines;
}
/** Width of a styled run as the board draws it. */
export function textMeasure(doc) {
  const context = doc.createElement("canvas").getContext("2d");
  return (text, run = {}, forceBold = false, size = 16) => {
    context.font = `${run.italic ? "italic " : ""}${run.bold || forceBold ? "600 " : ""}${size}px ${run.code ? "monospace" : "system-ui"}`;
    return context.measureText(text).width;
  };
}
/**
 * Give unplaced cards the size their text needs, and describe those boxes to
 * the layout engine. Returns null when only the source can say how it is
 * arranged (a group with its own direction).
 */
export function sizeForImport(model, source, doc, resolveTitle) {
  const measure = textMeasure(doc);
  const sizes = importedSizes(model.nodes, measure, resolveTitle);
  for (const n of model.nodes) if (sizes.has(n.id)) n.size ??= sizes.get(n.id);
  return model.nodes.some((n) => n.card) || /^\s*direction\s/m.test(source)
    ? null
    : layoutSeed(model, sizes, measure);
}
export function createLayout(svg, model, identify, options = {}) {
  const doc = svg.ownerDocument,
    element = (tag, attrs) => svgElement(tag, attrs, doc);
  const nodes = new Map(),
    measureContext = doc.createElement("canvas").getContext("2d");
  measureContext.font = "16px system-ui";
  for (const n of model.nodes.filter((n) => n.shape === "frame"))
    if (
      ![...svg.querySelectorAll(".node")].some((el) => identify(el) === n.id)
    ) {
      const el = element("g", { class: "node", id: `flowchart-${n.id}-frame` });
      svg.prepend(el);
    }
  for (const el of svg.querySelectorAll(".node")) {
    const id = identify(el),
      data = model.nodes.find((n) => n.id === id);
    if (!data) continue;
    const b = el.getBBox(),
      m = svg.getScreenCTM().inverse().multiply(el.getScreenCTM()),
      center = point(m, b.x + b.width / 2, b.y + b.height / 2);
    const n = {
      ...data,
      el,
      x: center.x,
      y: center.y,
      width:
        data.size?.width ||
        (options.preserveMermaidLayout
          ? Math.max(80, Math.ceil(b.width))
          : Math.max(160, Math.min(320, Math.ceil(b.width / 40) * 40))),
      height:
        data.size?.height ||
        (options.preserveMermaidLayout
          ? Math.max(48, Math.ceil(b.height))
          : Math.max(80, Math.ceil(b.height / 40) * 40)),
    };
    nodes.set(id, n);
    // An open text editor stays exactly where it is, or it would lose focus,
    // the caret and any unfinished composition.
    const live = options.keep?.parentElement === el ? options.keep : null;
    const draw = (...parts) =>
      live ? live.before(...parts) : el.append(...parts);
    if (!live) svg.append(el);
    el.classList.toggle("atlasweave-frame-node", n.shape === "frame");
    el.classList.toggle("atlasweave-text-node", n.shape === "text");
    el.classList.toggle("atlasweave-line-node", n.shape === "line");
    // Keep the node identity produced by Mermaid; use fixed-font, wrapping text inside resizable geometry.
    for (const child of [...el.childNodes]) if (child !== live) child.remove();
    n.shapeEl = element(n.shape === "diamond" ? "polygon" : "rect", {
      fill: n.fill,
      stroke: n.stroke,
      "stroke-width": 1.2,
      class: "atlasweave-shape-body",
    });
    if (n.shape === "line") {
      n.lineEl = element("line", { class: "atlasweave-standalone-line" });
      n.lineEl.style.stroke = n.stroke;
    }
    n.textEl = element("text", {
      "text-anchor": "middle",
      class: "atlasweave-node-text",
    });
    if (n.shape !== "frame" && n.shape !== "text")
      n.el.style.setProperty("--shape-ink", shapeInk(n.fill));
    n.textMarks = element("g", { class: "atlasweave-text-marks" });
    n.linkIndicator = element("g", {
      class: "atlasweave-link-indicator",
      role: "img",
      "aria-label": "Contains links",
    });
    n.linkIndicator.append(
      element("path", {
        d: "M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244",
      }),
    );
    if (!n.card) draw(n.shapeEl, n.textMarks, n.textEl, n.linkIndicator);
    if (n.lineEl) draw(n.lineEl);
    if (n.shape === "frame") {
      // The exterior title is part of the frame: select, drag and edit it.
      n.titleHit = element("rect", { class: "atlasweave-frame-title-hit" });
      draw(n.titleHit);
    }
    if (n.card) {
      n.cardEl = element("foreignObject", { class: "atlasweave-content-card" });
      const content = doc.createElement("div");
      content.className = `atlasweave-card-content atlasweave-card-${n.card.type}`;
      if (n.card.type === "table")
        content.style.setProperty(
          "--table-accent",
          n.fill === "#ffffff" ? "var(--hover)" : n.stroke,
        );
      if (n.card.type === "code" && n.card.language) {
        const lang = doc.createElement("div");
        lang.className = "atlasweave-language-label";
        lang.textContent = n.card.language;
        content.append(lang);
      }
      content.append(cardContent(doc, n.card, options.renderMath));
      n.cardEl.append(content);
      if (n.card.type === "code") {
        const overflow = doc.createElement("div");
        overflow.className = "atlasweave-code-overflow";
        overflow.textContent = "More code ↓";
        overflow.hidden = true;
        n.cardEl.append(overflow);
        content.addEventListener("scroll", () => updateCodeOverflow(n));
      }
      el.append(n.cardEl);
    }
  }
  const owners = frameOwners(model, nodes);
  const depth = (node) => {
    let level = 0;
    for (let owner = owners.get(node.id); owner; owner = owners.get(owner.id))
      level++;
    return level;
  };
  const frames = [...nodes.values()].filter((node) => node.shape === "frame");
  frames.sort((a, b) => depth(b) - depth(a));
  for (const frame of frames) {
    if (options.keep?.parentElement !== frame.el) svg.prepend(frame.el);
    frame.el.dataset.depth = String(depth(frame));
    frame.shapeEl.classList.add("atlasweave-frame-shape");
  }
  svg
    .querySelectorAll(
      ".edgePaths,.edgeLabels,.atlasweave-wires,.atlasweave-wire-labels,.atlasweave-wire-defs,.cluster",
    )
    .forEach((el) => el.remove());
  // Editable geometry now owns the styles. Mermaid's embedded ID selectors
  // would otherwise override the board's strokes, text marks and icons.
  svg.querySelector(":scope > style")?.remove();
  svg.style.removeProperty("max-width");
  const labelLayer = element("g", { class: "atlasweave-wire-labels" });
  const wires = element("g", { class: "atlasweave-wires" }),
    defs = element("defs", { class: "atlasweave-wire-defs" });
  const firstShape = [...svg.children].find(
    (el) =>
      el.classList.contains("node") &&
      !el.classList.contains("atlasweave-frame-node"),
  );
  svg.insertBefore(wires, firstShape || null);
  svg.insertBefore(labelLayer, firstShape || null);
  svg.append(defs);
  const links = model.edges.map((original, index) => {
    const edge = structuredClone(original);
    const markerId = `${svg.id}-board-arrow-${index}`,
      marker = element("marker", {
        id: markerId,
        viewBox: "0 0 10 10",
        refX: 7,
        refY: 5,
        markerWidth: 7,
        markerHeight: 7,
        orient: "auto-start-reverse",
      });
    marker.append(
      element("path", {
        d: "M 0 0 L 10 5 L 0 10 z",
        class: "atlasweave-connector-arrow",
        "stroke-linejoin": "round",
      }),
    );
    defs.append(marker);
    const g = element("g", {
        "data-edge": index,
        role: "button",
        tabindex: 0,
        "aria-label": `Connection ${index + 1}${edge.label ? `: ${edge.label}` : ""}`,
      }),
      hit = element("path", { class: "atlasweave-edge-hit" }),
      path = element("path", {
        class: "atlasweave-edge-line",
        fill: "none",
        "stroke-width": 2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "marker-end": `url(#${markerId})`,
        ...(edge.bidirectional ? { "marker-start": `url(#${markerId})` } : {}),
      });
    if (edge.dotted) path.setAttribute("stroke-dasharray", "3 5");
    applyConnectorColor(path, edge.color);
    applyConnectorColor(marker.firstElementChild, edge.color);
    g.append(hit, path);
    let label, labelBox, leader;
    if (edge.label) {
      labelBox = element("rect", { class: "atlasweave-edge-label-bg", rx: 5 });
      label = element("text", {
        "text-anchor": "middle",
        class: "atlasweave-wire-label",
      });
      leader = element("line", { class: "atlasweave-label-leader" });
      applyConnectorColor(leader, edge.color);
      const labelGroup = element("g", { "data-edge": index });
      labelGroup.append(leader, labelBox, label);
      labelLayer.append(labelGroup);
    }
    wires.append(g);
    return { edge, path, hit, label, labelBox, leader, marker, geometry: null };
  });
  function position(n) {
    n.el.setAttribute("transform", `translate(${n.x},${n.y})`);
  }
  const measureRun = textMeasure(doc);
  function textLines(n, size, width = n.width) {
    const inset =
      n.shape === "text" ? 0 : n.shape === "diamond" ? width * 0.55 : 32;
    return richLines(
      n.label,
      Math.max(32, width - inset),
      (text, run) => measureRun(text, run, n.shape === "frame", size),
      options.resolveLinkTitle,
    );
  }
  /** The largest size, up to the chosen one, that shows every line. */
  function fittingSize(n) {
    const chosen = n.textSize || 16;
    for (let size = chosen; size >= 6; size--)
      if (textLines(n, size).length * Math.ceil(size * 1.4) <= n.height - 28)
        return size;
    return Math.min(chosen, 6);
  }
  /** Height a growing box needs for its current text. */
  function neededHeight(n) {
    const size = n.textSize || 16;
    return Math.max(
      n.height,
      Math.ceil(
        (textLines(n, size).length * Math.ceil(size * 1.4) +
          (n.shape === "diamond" ? 60 : 28)) /
          20,
      ) * 20,
    );
  }
  function fitText(id, changes = {}) {
    let n = nodes.get(id);
    if (!n) return null;
    n = { ...n, ...changes };
    if (n.shape === "text")
      return annotationSize(
        { ...n, textWrap: false },
        (text, run) => measureRun(text, run, false, n.textSize || 16),
        options.resolveLinkTitle,
      );
    const size = n.textSize || 16;
    const measure = (text, run) =>
      measureRun(text, run, n.shape === "frame", size);
    const natural = Math.max(
      ...n.label
        .split("\n")
        .map((p) =>
          inlineRuns(p, options.resolveLinkTitle).reduce(
            (sum, r) => sum + measure(r.text, r),
            0,
          ),
        ),
      120,
    );
    const width =
      Math.ceil(Math.max(160, Math.min(FIT_WIDTH, natural + 40)) / 40) * 40;
    const lines = richLines(
      n.label,
      width - (n.shape === "diamond" ? width * 0.55 : 32),
      measure,
      options.resolveLinkTitle,
    );
    return {
      width,
      height:
        Math.ceil(
          Math.max(
            80,
            lines.length * Math.ceil(size * 1.4) +
              (n.shape === "diamond" ? 60 : 32),
          ) / 40,
        ) * 40,
    };
  }
  function resize(id, size) {
    const n = nodes.get(id);
    if (!n) return;
    if (n.shape === "text")
      size = annotationSize(
        n,
        (text, run) => measureRun(text, run, false, n.textSize || 16),
        options.resolveLinkTitle,
        n.textWrap ? size.width : undefined,
      );
    n.width = Math.min(
      4000,
      Math.max(n.shape === "text" ? 16 : 80, size.width),
    );
    n.height = Math.min(
      4000,
      Math.max(n.shape === "text" ? 24 : 48, size.height),
    );
    if (n.cardEl) {
      n.cardEl.setAttribute("x", -n.width / 2);
      n.cardEl.setAttribute("y", -n.height / 2);
      n.cardEl.setAttribute("width", n.width);
      n.cardEl.setAttribute("height", n.height);
      position(n);
      updateCodeOverflow(n);
      return { width: n.width, height: n.height };
    }
    const inset =
        n.shape === "text" ? 0 : n.shape === "diamond" ? n.width * 0.55 : 32,
      fontSize = n.sizing === "fit" ? fittingSize(n) : n.textSize || 16,
      lineHeight = Math.ceil(fontSize * 1.4),
      measure = (text, run) =>
        measureRun(text, run, n.shape === "frame", fontSize);
    n.fontSize = fontSize;
    n.textEl.style.fontSize = `${fontSize}px`;
    const allLines = richLines(
      n.label,
      Math.max(32, n.width - inset),
      measure,
      options.resolveLinkTitle,
    );
    const capacity = Math.max(
      1,
      Math.floor((n.height - (n.shape === "text" ? 0 : 28)) / lineHeight),
    );
    const lines =
      n.shape === "frame" ? allLines.slice(0, 1) : allLines.slice(0, capacity);
    const titleWidth = (line) =>
      line.runs.reduce((sum, run) => sum + measure(run.text, run), 0);
    n.textOverflow =
      n.shape === "frame" ? allLines.length > 1 : allLines.length > capacity;
    if (n.textOverflow && lines.length) {
      const last = lines[lines.length - 1];
      const runs = last.runs.map((run) => ({ ...run }));
      const available = Math.max(0, n.width - inset - last.indent);
      const width = () =>
        runs.reduce((sum, run) => sum + measure(run.text, run), 0);
      while (runs.length && width() + measure("…", {}) > available) {
        const run = runs[runs.length - 1];
        run.text = Array.from(run.text).slice(0, -1).join("");
        if (!run.text) runs.pop();
      }
      runs.push({ text: "…" });
      lines[lines.length - 1] = { ...last, runs };
    }
    if (n.shape === "diamond")
      n.shapeEl.setAttribute(
        "points",
        `0,${-n.height / 2} ${n.width / 2},0 0,${n.height / 2} ${-n.width / 2},0`,
      );
    else
      for (const [key, value] of Object.entries({
        x: -n.width / 2,
        y: -n.height / 2,
        width: n.width,
        height: n.height,
        rx: n.shape === "round" ? n.height / 2 : 10,
        ry: n.shape === "round" ? n.height / 2 : 10,
      }))
        n.shapeEl.setAttribute(key, value);
    if (n.lineEl) {
      const halfX = n.lineDirection === "vertical" ? 0 : n.width / 2;
      const halfY =
        n.lineDirection === "horizontal" || !n.lineDirection ? 0 : n.height / 2;
      const endY = n.lineDirection === "rising" ? -halfY : halfY;
      for (const [key, value] of Object.entries({
        x1: -halfX,
        x2: halfX,
        y1: -endY,
        y2: endY,
      }))
        n.lineEl.setAttribute(key, value);
    }
    n.linkIndicator.toggleAttribute(
      "hidden",
      !n.link && !inlineRuns(n.label).some((run) => run.link),
    );
    n.linkIndicator.setAttribute(
      "transform",
      `translate(${n.width / 2 - 24},${-n.height / 2 + 6}) scale(.75)`,
    );
    if (n.shape === "frame") {
      const width = Math.min(n.width, titleWidth(lines[0]) + 16);
      for (const [key, value] of Object.entries({
        x: -n.width / 2,
        y: -n.height / 2 - FRAME_TITLE_SPACE + 4,
        width: Math.max(48, width),
        height: FRAME_TITLE_SPACE - 4,
      }))
        n.titleHit.setAttribute(key, value);
    }
    n.visual = null;
    n.textEl.setAttribute("text-anchor", "start");
    n.textEl.replaceChildren();
    n.textMarks.replaceChildren();
    let anchor;
    lines.forEach((line, i) => {
      const alignment =
        n.shape === "frame" || line.list
          ? "left"
          : n.textAlignments?.[line.paragraph] ||
            n.textAlign ||
            (n.shape === "text" ? "left" : "center");
      const usable = n.width - inset,
        total = line.runs.reduce((sum, r) => sum + measure(r.text, r), 0);
      let x =
        alignment === "center"
          ? -total / 2
          : alignment === "right"
            ? n.width / 2 - inset / 2 - total
            : -n.width / 2 + inset / 2;
      if (n.shape === "frame") x = -n.width / 2 + 4;
      x += line.indent;
      const y =
        n.shape === "frame"
          ? -n.height / 2 - 12 + i * lineHeight
          : (n.verticalAlign === "top"
              ? -1
              : n.verticalAlign === "bottom"
                ? 1
                : 0) *
              Math.max(0, (n.height - lines.length * lineHeight) / 2 - 14) +
            (i - (lines.length - 1) / 2) * lineHeight +
            fontSize * 0.3125;
      if (n.shape === "text" && line.runs.length) {
        // What the eye sees: first cap line to last baseline, no line gaps.
        const seen = (n.visual ||= {
          left: x,
          right: x,
          top: y - fontSize * 0.72,
          bottom: y,
        });
        seen.left = Math.min(seen.left, x);
        seen.right = Math.max(seen.right, x + total);
        seen.bottom = y;
      }
      const spaces = line.runs.filter((r) => /^\s+$/.test(r.text)).length;
      const extra =
        alignment === "justify" && !line.last && spaces
          ? Math.max(0, (usable - total) / spaces)
          : 0;
      for (const run of line.runs) {
        const w = measure(run.text, run);
        if (run.highlight)
          n.textMarks.append(
            element("rect", {
              x: x - 1,
              y: y - fontSize,
              width: w + 2,
              height: lineHeight - 2,
              rx: 2,
              opacity: ".85",
            }),
          );
        const span = element("tspan", { x, y });
        span.textContent = run.text;
        if (run.bold) span.setAttribute("font-weight", "600");
        if (run.italic) span.setAttribute("font-style", "italic");
        if (run.code) span.setAttribute("font-family", "monospace");
        if (run.link) {
          if (
            !anchor ||
            anchor.dataset.textLink !== run.link ||
            anchor.dataset.internal !== String(run.internal)
          ) {
            anchor = element("a", {
              "data-text-link": run.link,
              "data-internal": String(run.internal),
              role: "link",
              tabindex: 0,
              class: "atlasweave-inline-link",
            });
            n.textEl.append(anchor);
          }
          span.setAttribute("text-decoration", "underline");
          anchor.append(span);
          anchor.setAttribute("aria-label", anchor.textContent);
        } else {
          anchor = null;
          n.textEl.append(span);
        }
        x += w + (/^\s+$/.test(run.text) ? extra : 0);
      }
    });
    const title = element("title");
    title.textContent = n.label;
    if (n.textOverflow) n.textEl.append(title);
    if (n.mathSource !== n.label) {
      n.mathEl?.remove();
      n.mathEl = mathLabel(
        svg.ownerDocument,
        n.label,
        options.renderMath,
        options.resolveLinkTitle,
      );
      n.mathSource = n.label;
      if (n.mathEl) n.el.append(n.mathEl);
    }
    n.textEl.style.display = n.mathEl || n.card ? "none" : "";
    n.textMarks.style.display = n.mathEl || n.card ? "none" : "";
    if (n.mathEl) {
      for (const [key, value] of Object.entries({
        x: -n.width / 2 + inset / 2,
        y:
          n.shape === "frame"
            ? -n.height / 2 - FRAME_TITLE_SPACE
            : -n.height / 2 + 14,
        width: Math.max(32, n.width - inset),
        height: n.shape === "frame" ? FRAME_TITLE_SPACE : n.height - 28,
      }))
        n.mathEl.setAttribute(key, value);
      n.mathEl.classList.add("atlasweave-node-math");
      const content = n.mathEl.firstElementChild;
      if (n.verticalAlign)
        content.style.justifyContent = {
          top: "flex-start",
          middle: "center",
          bottom: "flex-end",
        }[n.verticalAlign];
      content.style.fontSize = `${fontSize}px`;
      content.style.textAlign =
        n.textAlign || (n.shape === "text" ? "left" : "center");
      content.classList.toggle("atlasweave-math-frame", n.shape === "frame");
    }
    position(n);
    return { width: n.width, height: n.height };
  }
  function updateCodeOverflow(node) {
    if (node.card?.type !== "code" || !node.cardEl) return;
    const content = node.cardEl.firstElementChild;
    const cue = node.cardEl.lastElementChild;
    cue.hidden =
      content.scrollHeight - content.scrollTop <= content.clientHeight + 2;
  }
  /** Box used for alignment: cards by their border, labels by their glyphs. */
  function alignmentBox(id) {
    const n = nodes.get(id);
    const { visual } = n;
    if (!visual || n.mathEl)
      return { id, x: n.x, y: n.y, width: n.width, height: n.height };
    return {
      id,
      x: n.x + (visual.left + visual.right) / 2,
      y: n.y + (visual.top + visual.bottom) / 2,
      width: visual.right - visual.left,
      height: visual.bottom - visual.top,
    };
  }
  function move(id, p) {
    const n = nodes.get(id);
    if (n) {
      n.x = p.x;
      n.y = p.y;
      position(n);
    }
  }
  /** A label moved well away keeps a thin thread to the line it names. */
  function drawLeader(link, geo, size) {
    if (!link.leader) return;
    const tether = labelTether(geo.points, geo.label, size);
    link.leader.style.display = tether.gap > LEADER_DISTANCE ? "" : "none";
    for (const [key, value] of Object.entries({
      x1: tether.from.x,
      y1: tether.from.y,
      x2: tether.to.x,
      y2: tether.to.y,
    }))
      link.leader.setAttribute(key, value);
  }
  /** The board as routed: a line being moved ends where the pointer has it. */
  function plan(extra = null) {
    const boxes = new Map(nodes),
      edges = links.map((link, i) => {
        const edge = { ...link.edge };
        for (const [end, box] of [
          ["from", link.previewFrom],
          ["to", link.previewTo],
        ])
          if (box) {
            edge[end] = `preview:${i}:${end}`;
            // A loose end is a point in space, not something to route around.
            boxes.set(edge[end], { ...box, id: edge[end] });
          }
        return edge;
      });
    if (!extra) return planConnectors(edges, boxes);
    if (extra.box)
      boxes.set(extra.edge.to, { ...extra.box, id: extra.edge.to });
    return planConnectors([...edges, extra.edge], boxes).at(-1);
  }
  /** The route a new connection will get, exactly as it will be drawn. */
  const previewRoute = (edge, box = null) => plan({ edge, box })?.points || [];
  function redraw() {
    const planned = plan(),
      ends = stemEnds(planned),
      labelRects = [],
      cards = [...nodes.values()]
        .filter((n) => n.shape !== "frame")
        .map((n) => ({
          x: n.x - n.width / 2,
          y: n.y - n.height / 2,
          width: n.width,
          height: n.height,
        }));
    for (const [index, link] of links.entries()) {
      const item = planned[index];
      if (!item) continue;
      const { path, hit, label, labelBox: background } = link,
        { edge, geo } = item,
        { a, b } = item;
      const width =
        edge.labelWidth ||
        Math.max(100, Math.min(240, Math.hypot(b.x - a.x, b.y - a.y) * 0.55));
      const fontSize = edge.labelFontSize || 13;
      measureContext.font = `${fontSize}px system-ui`;
      const lines = label
          ? wrapText(
              edge.label,
              width,
              (s) => measureContext.measureText(s).width,
            )
          : [],
        textWidth = lines.length
          ? Math.max(...lines.map((s) => measureContext.measureText(s).width))
          : 0;
      measureContext.font = "16px system-ui";
      if (geo.points) {
        const together = (other) =>
          other && other !== item && item.stem && other.stem === item.stem;
        const others = planned.flatMap((other) =>
          other && other !== item && !together(other) && other.points
            ? [other.points]
            : [],
        );
        // Markers scale with the 2px stroke.
        const shared = ends.get(item.stem);
        const arrowSize =
          Math.min(
            tipLength(geo.points, edge.bidirectional),
            shared?.tip ?? Infinity,
          ) / 2;
        link.marker.setAttribute("markerWidth", arrowSize);
        link.marker.setAttribute("markerHeight", arrowSize);
        geo.d = connectorPath(insetEndpoints(geo.points, shared?.gap), others);
        if (label) {
          const size = {
            width: textWidth + 16,
            height: lines.length * fontSize * 1.4 + 6,
          };
          geo.baseLabel = labelAnchor(geo.points, edge);
          geo.label = edge.labelOffset
            ? {
                x: geo.baseLabel.x + edge.labelOffset.x,
                y: geo.baseLabel.y + edge.labelOffset.y,
              }
            : placeLabel(geo.points, size, {
                cards,
                labels: labelRects,
                lines: others,
                siblings: planned.filter(together).map((other) => other.points),
              });
          labelRects.push(labelBox(geo.label, size));
          drawLeader(link, geo, size);
        }
      }
      link.geometry = geo;
      path.setAttribute("d", geo.d);
      hit.setAttribute("d", geo.d);
      if (link.mathSource !== edge.label) {
        link.mathEl?.remove();
        link.mathEl = mathLabel(
          svg.ownerDocument,
          edge.label || "",
          options.renderMath,
          options.resolveLinkTitle,
        );
        link.mathSource = edge.label;
        if (link.mathEl) label?.parentElement.append(link.mathEl);
      }
      if (link.mathEl) {
        const height = Math.max(
          fontSize * 3,
          lines.length * fontSize * 1.4 + 12,
        );
        for (const [key, value] of Object.entries({
          x: geo.label.x - width / 2,
          y: geo.label.y - height / 2,
          width,
          height,
        }))
          link.mathEl.setAttribute(key, value);
        link.mathEl.style.fontSize = `${fontSize}px`;
      }
      if (label) {
        label.style.display = link.mathEl ? "none" : "";
        label.style.fontSize = `${fontSize}px`;
        label.replaceChildren();
        lines.forEach((line, i) => {
          const span = element("tspan", {
            x: geo.label.x,
            y:
              geo.label.y + (i - (lines.length - 1) / 2) * (fontSize * 1.4) - 7,
          });
          span.textContent = line;
          label.append(span);
        });
        const box = link.mathEl
          ? {
              x: Number(link.mathEl.getAttribute("x")),
              y: Number(link.mathEl.getAttribute("y")),
              width: Number(link.mathEl.getAttribute("width")),
              height: Number(link.mathEl.getAttribute("height")),
            }
          : label.getBBox();
        for (const [key, value] of Object.entries({
          x: box.x - 6,
          y: box.y - 3,
          width: box.width + 12,
          height: box.height + 6,
        }))
          background.setAttribute(key, value);
      }
    }
    // Give Electron a real SVG viewport. A 1px viewport with visible overflow
    // can leave stale raster tiles when panning or changing the background.
    const b = bounds();
    svg.setAttribute("viewBox", `${b.x} ${b.y} ${b.width} ${b.height}`);
    svg.setAttribute("width", b.width);
    svg.setAttribute("height", b.height);
    svg.classList.add("atlasweave-world-svg");
    svg.style.left = `${b.x}px`;
    svg.style.top = `${b.y}px`;
  }
  function bounds() {
    if (!nodes.size) return { x: 0, y: 0, width: 100, height: 100 };
    const xs = [],
      ys = [];
    for (const n of nodes.values()) {
      xs.push(n.x - n.width / 2, n.x + n.width / 2);
      ys.push(
        n.y - n.height / 2 - (n.shape === "frame" ? FRAME_TITLE_SPACE : 0),
        n.y + n.height / 2,
      );
    }
    for (const layer of [wires, labelLayer])
      if (layer.childElementCount) {
        const b = layer.getBBox();
        xs.push(b.x, b.x + b.width);
        ys.push(b.y, b.y + b.height);
      }
    const x = Math.min(...xs) - 40,
      y = Math.min(...ys) - 40;
    return {
      x,
      y,
      width: Math.max(...xs) - x + 40,
      height: Math.max(...ys) - y + 40,
    };
  }
  for (const n of nodes.values()) {
    if (n.position) {
      n.x = n.position.x;
      n.y = n.position.y;
    } else if (!options.preserveMermaidLayout) {
      n.x = Math.round(n.x / 20) * 20;
      n.y = Math.round(n.y / 20) * 20;
    }
    if (n.cardEl) {
      n.cardEl.setAttribute("width", 840);
      n.cardEl.setAttribute("height", 440);
      const content = n.cardEl.firstElementChild;
      resize(
        n.id,
        n.card?.type === "code" && n.size
          ? n.size
          : {
              width: content.offsetWidth + 1,
              height: content.offsetHeight + 1,
            },
      );
    } else resize(n.id, { width: n.width, height: n.height });
  }
  const loose = [...nodes.values()].filter(
    (n) => !n.position && n.shape !== "frame",
  );
  const spread = spreadApart(loose);
  if (spread > 1)
    for (const n of loose) move(n.id, { x: n.x * spread, y: n.y * spread });
  for (const f of frames)
    if (!f.position) {
      const members = f.members.map((id) => nodes.get(id)).filter(Boolean);
      if (members.length) {
        const l = Math.min(...members.map((n) => n.x - n.width / 2)) - 40,
          r = Math.max(...members.map((n) => n.x + n.width / 2)) + 40,
          t = Math.min(...members.map((n) => n.y - n.height / 2)) - 80,
          b = Math.max(...members.map((n) => n.y + n.height / 2)) + 40;
        resize(f.id, { width: r - l, height: b - t });
        move(f.id, { x: (l + r) / 2, y: (t + b) / 2 });
      }
    }
  if (options.preserveMermaidLayout) {
    const axis = ["TD", "TB", "BT"].includes(model.direction) ? "y" : "x";
    const length = axis === "x" ? "width" : "height";
    const parents = new Map();
    for (const frame of frames)
      for (const id of frame.members) parents.set(id, frame.id);
    const groups = new Map();
    for (const frame of frames) {
      const parent = parents.get(frame.id);
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(frame);
    }
    // Keep Mermaid's internal node arrangement. Separate frames on the main
    // axis when the editable frame padding makes neighboring groups overlap.
    const shift = (frame, delta) => {
      move(frame.id, { x: frame.x, y: frame.y, [axis]: frame[axis] + delta });
      for (const id of frame.members) {
        const member = nodes.get(id);
        if (member?.shape === "frame") shift(member, delta);
        else if (member)
          move(id, { x: member.x, y: member.y, [axis]: member[axis] + delta });
      }
    };
    const arrangeFrames = (parent) => {
      const siblings = groups.get(parent?.id) || [];
      for (const frame of siblings) arrangeFrames(frame);
      siblings.sort((a, b) => a[axis] - b[axis]);
      let boundary = -Infinity;
      for (const frame of siblings) {
        const start = frame[axis] - frame[length] / 2;
        if (start < boundary) shift(frame, boundary - start);
        boundary = frame[axis] + frame[length] / 2 + 80;
      }
      if (!parent || !siblings.length) return;
      const end =
        Math.max(...siblings.map((frame) => frame[axis] + frame[length] / 2)) +
        40;
      const extension = end - (parent[axis] + parent[length] / 2);
      if (extension > 0) {
        resize(parent.id, {
          width: parent.width,
          height: parent.height,
          [length]: parent[length] + extension,
        });
        move(parent.id, {
          x: parent.x,
          y: parent.y,
          [axis]: parent[axis] + extension / 2,
        });
      }
    };
    arrangeFrames();
  }
  redraw();
  return {
    nodes,
    links,
    move,
    resize,
    fitText,
    neededHeight,
    alignmentBox,
    redraw,
    previewRoute,
    bounds,
    positions() {
      return Object.fromEntries(
        [...nodes].map(([id, n]) => [
          id,
          { x: Math.round(n.x * 100) / 100, y: Math.round(n.y * 100) / 100 },
        ]),
      );
    },
  };
}
