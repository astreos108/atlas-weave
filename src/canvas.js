import { createPointerInteractions } from "./board/pointer-interactions.js";
import { createConnectorInteractions } from "./board/connector-interactions.js";
import { createSelectionControls } from "./board/selection-controls.js";
import { createViewport } from "./board/viewport.js";
import { createTextSession } from "./board/text-session.js";
import { createBoardPreferences } from "./board/preferences.js";
import { createClipboardController } from "./board/clipboard-controller.js";
import { createSourceDialog } from "./board/source-dialog.js";
import { createMinimap } from "./board/minimap.js";
import { createGuide } from "./board/guide.js";
import { createLiveEdits } from "./board/live-edits.js";
import { createTooltips } from "./board/tooltips.js";
import { createCardEditor } from "./board/card-editor.js";
import { cardNode, cardTypes } from "./content-card.js";
import { duplicateOffset, learnedOffset } from "./thought-placement.js";
import { distanceToRoute, pickNode } from "./board/hit-target.js";
import { neighbourInDirection } from "./board/keyboard-navigation.js";
import { summarizeChange } from "./domain/change-summary.js";
import { orderedPresentationNodes } from "./domain/presentation-order.js";
import {
  DEFAULT_BOARD_PAPER,
  DEFAULT_THOUGHT_COLOR,
  thoughtColor,
} from "./appearance.js";
import { setMarkup } from "./markup.js";
import {
  membersFor,
  frameOwners,
  updateFrameMembership,
  createFrame,
  removeNodes,
} from "./domain/board-actions.js";
import { createSaveQueue } from "./workflows/save-queue.js";
import mermaid, { prepareSvg } from "./mermaid-renderer.js";
import { createLayout, sizeForImport } from "./layout.js";
import { INITIAL, parse, serialize, nextId } from "./model.js";

import { button } from "./icons.js";
let instance = 0;
export function mount(root, options) {
  const doc = root.ownerDocument,
    win = doc.defaultView;
  root.classList.add("atlasweave");
  const uid = ++instance,
    abort = new AbortController();
  let presenting = false,
    presentIndex = 0,
    selection = new Set(),
    spacePan = false,
    source = options.source || INITIAL,
    model = parse(source),
    selected = null,
    selectedEdge = null,
    tool = "select",
    zoom = 1,
    pan = { x: 0, y: 0 },
    layout = null,
    epoch = 0,
    disposed = false,
    history = [source],
    cursor = 0,
    saveQueue = null,
    drag = null,
    hoveredNode = null,
    editing = null,
    draft = null,
    title = options.title || "Untitled board",
    suppressClick = false,
    keyboardConnect = null,
    notice = null,
    clickedAway = 0,
    lastDuplicate = null,
    viewTimer = 0,
    defaultBoxColor = thoughtColor(
      options.defaultBoxColor || DEFAULT_THOUGHT_COLOR.fill,
    );
  // Obsidian pops up any aria-label on hover, so the canvas is named by an element.
  setMarkup(
    root,
    `<main class="atlasweave-workspace"><div class="atlasweave-canvas" tabindex="0" aria-labelledby="atlasweave-board-label-${uid}"><span id="atlasweave-board-label-${uid}" hidden>Board. Drag shapes to move. Double-click to edit text.</span><div class="atlasweave-transform"><div class="atlasweave-diagram"></div></div><div class="atlasweave-empty" hidden>A little room to think.<small>Double-click anywhere to add a shape.</small></div></div>
    <button class="atlasweave-title" aria-label="Rename board" title="Rename board"></button><button class="atlasweave-recover" data-action="fit" hidden>Zoom to content</button><svg class="atlasweave-guides"></svg><div class="atlasweave-paste-menu atlasweave-popover" hidden role="menu"></div><nav class="atlasweave-toolbar" aria-label="Board tools"><div class="atlasweave-well">${button("select", "Select (V)", 'data-tool="select"')}${button("hand", "Pan (H or Space)", 'data-tool="hand"')}</div><i></i> ${button("rect", "Shapes", 'data-action="shapes" aria-expanded="false"')}${button("text", "Place text (T)", 'data-tool="text"')}${button("line", "Draw line (L)", 'data-tool="line"')}<div class="atlasweave-shape-menu atlasweave-popover" aria-label="Shape choices" hidden>${button("rect", "Add rectangle (R)", 'data-tool="rect"')}${button("round", "Add pill (O)", 'data-tool="round"')}${button("diamond", "Add decision (D)", 'data-tool="diamond"')}${button("table", "Add table (B)", 'data-tool="table"')}${button("source", "Add code block (K)", 'data-tool="code"')}${button("latex", "Add LaTeX block (M)", 'data-tool="latex"')}</div>${button("connect", "Connect shapes (C)", 'data-tool="connect"')}${button("frame", "Frame selection", 'data-action="frame" data-key="⇧."')}<i></i>${button("more", "More board options", 'data-action="more" aria-expanded="false"')}</nav>
    <div class="atlasweave-more atlasweave-popover" hidden role="menu" aria-label="Board options"><div class="atlasweave-board-name"></div><div class="atlasweave-menu-actions">${button("board", "New board", 'data-action="new"')}${button("import", "Import file", 'data-action="import"')}${button("source", "Mermaid source", 'data-action="source"')}${button("arrange", "Auto layout", 'data-action="arrange"')}${button("export", "Export Markdown", 'data-action="export"')}${button("image", "Copy as PNG (⌘⇧C)", 'data-action="copy-png"')}${button("vector", "Copy as SVG", 'data-action="copy-svg"')}${button("grid", "Snap to grid", 'data-action="snap"')}${button("dots", "Show grid dots", 'data-action="grid"')}${button("present", "Present board", 'data-action="present"')}${button("guide", "Show the guide", 'data-action="guide"')}${button("support", "Support development on Ko-fi", 'data-action="support"')}</div><div class="atlasweave-background-controls" role="group" aria-label="Board background"><button data-background="ivory" aria-label="Ivory background" title="Ivory background"><span class="atlasweave-background-swatch atlasweave-bg-ivory"></span></button><button data-background="ice" aria-label="Ice background" title="Ice background"><span class="atlasweave-background-swatch atlasweave-bg-ice"></span></button><button data-background="sage" aria-label="Sage background" title="Sage background"><span class="atlasweave-background-swatch atlasweave-bg-sage"></span></button><input class="atlasweave-background-hex" aria-label="Background hex color" title="Background hex color" placeholder="${DEFAULT_BOARD_PAPER}" maxlength="7" spellcheck="false"></div><div class="atlasweave-text-preferences"><button data-action="counter" aria-label="Character counter" title="Character counter" aria-pressed="false">Aa</button><input type="number" class="atlasweave-character-target" aria-label="Character target" title="Soft character target" min="1" max="10000" value="280"></div><div class="atlasweave-theme-controls">${button("sun", "Light mode", 'data-action="light"')}${button("moon", "Dark mode", 'data-action="dark"')}</div></div>
    <div class="atlasweave-context atlasweave-popover" hidden role="toolbar" aria-label="Selection options"></div><div class="atlasweave-palette atlasweave-popover" hidden aria-label="Shape colors"></div><div class="atlasweave-selection-menu atlasweave-popover" hidden role="menu"></div><div class="atlasweave-handles" hidden></div><div class="atlasweave-resizers" hidden></div><div class="atlasweave-edge-controls" hidden></div><div class="atlasweave-selection-bounds" hidden></div><div class="atlasweave-marquee" hidden></div>
    <svg class="atlasweave-preview" hidden><defs><marker id="atlasweave-preview-${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10" class="atlasweave-preview-arrow"/></marker></defs><rect class="atlasweave-thought-ghost" rx="9" hidden/><path class="atlasweave-preview-line" marker-end="url(#atlasweave-preview-${uid})"/></svg>
    <section class="atlasweave-guide atlasweave-popover" aria-labelledby="atlasweave-guide-title-${uid}" hidden><div class="atlasweave-guide-title" id="atlasweave-guide-title-${uid}" role="heading" aria-level="2"></div><div class="atlasweave-guide-body" aria-live="polite"></div><button type="button" class="atlasweave-guide-close" data-action="close-guide"></button></section>
    <div class="atlasweave-zoom"><div class="atlasweave-minimap" role="img" aria-label="Map of the board. Click or drag to move the view." hidden></div><div class="atlasweave-zoom-controls">${button("undo", "Undo", 'data-action="undo"')}${button("redo", "Redo", 'data-action="redo"')}<div class="atlasweave-well">${button("minus", "Zoom out", 'data-action="out"')}<button class="atlasweave-percent" data-action="fit" title="Fit diagram" aria-label="Fit diagram">100%</button>${button("plus", "Zoom in", 'data-action="in"')}</div></div></div>
    <div class="atlasweave-presenter atlasweave-popover" hidden>${button("minus", "Previous idea", 'data-action="previous"')}<span class="atlasweave-present-title"></span><select class="atlasweave-presentation-order" aria-label="Presentation order" title="Move this idea in the presentation"></select>${button("plus", "Next idea", 'data-action="next"')}${button("close", "Exit presentation", 'data-action="exit-present"')}</div><span class="atlasweave-status" role="status">All changes saved locally</span><div class="atlasweave-modal-backdrop" hidden><section class="atlasweave-source-dialog atlasweave-popover" role="dialog" aria-modal="true" aria-label="Mermaid source"><div class="atlasweave-dialog-heading"><strong>Mermaid</strong>${button("close", "Close source", 'data-action="close-source"')}</div><textarea class="atlasweave-source" spellcheck="false" aria-label="Mermaid source"></textarea><div class="atlasweave-source-error" role="alert"></div><div class="atlasweave-dialog-footer"><label>Direction <select class="atlasweave-direction"><option value="LR">Left → right</option><option value="TD">Top → bottom</option><option value="RL">Right → left</option><option value="BT">Bottom → top</option></select></label><button data-action="import-file" class="atlasweave-import-file" hidden>Choose file…</button><button class="atlasweave-primary" data-action="apply-source">Apply changes</button></div></section></div>
    <input class="atlasweave-file" type="file" accept=".board,.md,.mmd,.mermaid,.svg,.json,.excalidraw,.tldr,text/plain" hidden></main>`,
  );
  const $ = (s) => root.querySelector(s),
    canvas = $(".atlasweave-canvas"),
    diagram = $(".atlasweave-diagram"),
    transform = $(".atlasweave-transform"),
    context = $(".atlasweave-context"),
    handles = $(".atlasweave-handles"),
    palette = $(".atlasweave-palette"),
    more = $(".atlasweave-more"),
    modal = $(".atlasweave-modal-backdrop");
  $(".atlasweave-board-name").textContent = title;
  $(".atlasweave-title").textContent = title;
  const preferences = createBoardPreferences({
    root,
    $,
    signal: abort.signal,
    options,
    refreshView() {
      if (layout) view();
    },
    refreshEditor() {
      editing?.editor.update();
    },
    status,
  });
  const { setTheme, setAppearance, setTextPreferences, setSnap, snapped } =
    preferences;
  // Shortcuts are printed on the tools, not only in their tooltips.
  for (const b of root.querySelectorAll(".atlasweave-toolbar [data-tool]")) {
    const key = / \((\w)\b/.exec(b.title)?.[1];
    if (key) b.dataset.key = key;
  }
  if (options.openSettings) {
    const settingsButton = doc.createElement("button");
    settingsButton.type = "button";
    settingsButton.dataset.action = "settings";
    settingsButton.setAttribute("aria-label", "AtlasWeave settings");
    settingsButton.title = "AtlasWeave settings";
    settingsButton.textContent = "Settings";
    more.querySelector(".atlasweave-menu-actions").append(settingsButton);
  }
  if (options.managedSettings) {
    more.classList.add("atlasweave-managed");
    for (const b of more.querySelectorAll(".atlasweave-menu-actions button")) {
      b.removeAttribute("title");
      const label = b.getAttribute("aria-label");
      b.removeAttribute("aria-label");
      if (["snap", "grid", "support"].includes(b.dataset.action))
        b.hidden = true;
      else if (b.dataset.action === "settings") continue;
      else b.append(doc.createTextNode(label.split(" (")[0]));
    }
  }
  if (!options.newBoard) $("[data-action=new]").hidden = true;
  function on(el, event, fn, opts = {}) {
    el.addEventListener(event, fn, { ...opts, signal: abort.signal });
  }
  createTooltips({ doc, root, on });
  function status(text, error = false) {
    $(".atlasweave-status").textContent = text;
    $(".atlasweave-status").classList.toggle("atlasweave-error", error);
  }
  saveQueue = createSaveQueue(
    async (snapshot) => {
      if (!notice || notice.until < Date.now()) status("Saving…");
      await options.save?.(snapshot, title);
      if (!disposed) status(savedStatus());
    },
    (e) => {
      if (!disposed)
        status(
          `Save failed: ${e.message}. Unsaved work retained; export a copy.`,
          true,
        );
    },
  );
  /** Say what just happened, and keep it readable past the save that follows. */
  function announce(text) {
    notice = { text, until: Date.now() + 4000 };
    status(text);
  }
  const guide = createGuide({
    doc,
    $,
    canvas,
    guide: options.guide,
    save: (state) =>
      Promise.resolve(options.setGuide?.(state)).catch(() =>
        status("Could not save guide progress.", true),
      ),
    announce,
  });
  const savedStatus = () =>
    notice && notice.until > Date.now()
      ? notice.text
      : "All changes saved locally";
  function persist() {
    saveQueue.enqueue(source);
  }
  function nodeId(el) {
    return (
      el && model?.nodes.find((n) => el.id.includes(`flowchart-${n.id}-`))?.id
    );
  }
  const {
    toWorld,
    toLocal,
    view,
    fit,
    isFitted,
    focusIdea,
    present,
    exitPresent,
    scale,
    bindWheel,
    bindPresenter,
  } = createViewport({
    board: {
      get selection() {
        return selection;
      },
      set selection(value) {
        selection = value;
      },
      get selected() {
        return selected;
      },
      set selected(value) {
        selected = value;
      },
      get selectedEdge() {
        return selectedEdge;
      },
      set selectedEdge(value) {
        selectedEdge = value;
      },
      get zoom() {
        return zoom;
      },
      set zoom(value) {
        zoom = value;
      },
      get pan() {
        return pan;
      },
      set pan(value) {
        pan = value;
      },
      get presenting() {
        return presenting;
      },
      set presenting(value) {
        presenting = value;
      },
      get presentIndex() {
        return presentIndex;
      },
      set presentIndex(value) {
        presentIndex = value;
      },
      get layout() {
        return layout;
      },
      get model() {
        return model;
      },
      get drag() {
        return drag;
      },
    },
    $,
    root,
    canvas,
    diagram,
    transform,
    on,
    finishText: () => finishText(),
    positionEditor: () => positionEditor(),
    onView: () => {
      win.clearTimeout(viewTimer);
      viewTimer = win.setTimeout(
        () => options.onViewport?.({ zoom, pan: { ...pan } }),
        400,
      );
    },
    change,
    placeControls: () => placeControls(),
    positionCardEditor: () => cardEditor.position(),
    highlight: () => highlight(),
    hideMenus,
    selectionControls: () => selectionControls(),
  });
  bindPresenter();
  function hideMenus() {
    closeMenu(false);
    $(".atlasweave-paste-menu").hidden = true;
    more.hidden = true;
    $(".atlasweave-shape-menu").hidden = true;
    $("[data-action=shapes]").setAttribute("aria-expanded", "false");
    palette.hidden = true;
    $("[data-action=more]").setAttribute("aria-expanded", "false");
  }
  const minimap = createMinimap({
    board: {
      get selection() {
        return selection;
      },
      get layout() {
        return layout;
      },
      get drag() {
        return drag;
      },
      get presenting() {
        return presenting;
      },
      get zoom() {
        return zoom;
      },
      get pan() {
        return pan;
      },
    },
    $,
    root,
    canvas,
    on,
    setPan(value) {
      pan = value;
      view();
    },
  });
  const {
    syncSelection,
    highlight,
    placePorts,
    placeControls,
    selectionControls: buildSelectionControls,
    selectNode,
    selectEdge,
    revealEdgeHandle,
    closeMenu,
    tidy,
    bindSelectionActions,
    toolbarObstacles,
    toolbarBounds,
  } = createSelectionControls({
    board: {
      get selection() {
        return selection;
      },
      set selection(value) {
        selection = value;
      },
      get selected() {
        return selected;
      },
      set selected(value) {
        selected = value;
      },
      get selectedEdge() {
        return selectedEdge;
      },
      set selectedEdge(value) {
        selectedEdge = value;
      },
      get layout() {
        return layout;
      },
      get model() {
        return model;
      },
      get drag() {
        return drag;
      },
      get keyboardConnect() {
        return keyboardConnect;
      },
      get hoveredNode() {
        return hoveredNode;
      },
      get editing() {
        return editing;
      },
      get presenting() {
        return presenting;
      },
      get tool() {
        return tool;
      },
      get zoom() {
        return zoom;
      },
      get pan() {
        return pan;
      },
    },
    $,
    doc,
    canvas,
    diagram,
    context,
    handles,
    palette,
    on,
    nodeId,
    toLocal,
    hideMenus,
    updateMinimap: minimap.update,
    isCardEditing: () => cardEditor.active,
    startText: (...args) => startText(...args),
    change,
    duplicate,
    planDuplicate,
    removeSelection,
    showGhost: (box) => showGhost(box),
    getDefaultBoxColor: () => defaultBoxColor,
    snapshotModel,
  });
  function selectionControls() {
    keepFocus(buildSelectionControls);
  }
  on(handles, "dblclick", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (selected) fitText(selected);
  });
  on($(".atlasweave-resizers"), "dblclick", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (selected) fitText(selected);
  });
  on($(".atlasweave-resizers"), "pointerdown", (e) => startResize(e));
  /**
   * Rebuilding the board or its controls can remove the focused element.
   * Shortcuts such as undo must keep working, so the canvas takes over.
   */
  function keepFocus(rebuild) {
    const focused = root.contains(doc.activeElement);
    rebuild();
    if (focused && !root.contains(doc.activeElement))
      canvas.focus({ preventScroll: true });
  }
  async function render(autoFit = false, editAfter = null, fresh = false) {
    const ticket = ++epoch;
    model = parse(source);
    guide.setEditable(!!model);
    try {
      const existing = diagram.querySelector("svg");
      if (layout && model?.nodes.every((n) => n.position) && existing) {
        for (const el of [...existing.querySelectorAll(".node")])
          if (!nodeId(el)) el.remove();
        for (const n of model.nodes)
          if (
            ![...existing.querySelectorAll(".node")].some(
              (el) => nodeId(el) === n.id,
            )
          ) {
            const el = doc.createElementNS("http://www.w3.org/2000/svg", "g");
            el.id = `flowchart-${n.id}-board`;
            el.classList.add("node");
            existing.append(el);
          }
        keepFocus(() => {
          layout = createLayout(existing, model, nodeId, {
            resolveLinkTitle: resolveBoardLinkTitle,
            renderMath: options.renderMath,
            keep: editing?.foreign,
          });
          reattachText();
          $(".atlasweave-empty").hidden = !!model.nodes.length;
          if (autoFit) fit();
          selectionControls();
        });
        if (editAfter) startText(editAfter, null, { fresh });
        return;
      }
      // Plain Mermaid: nobody has placed a card or chosen a kind of line yet.
      const unplaced =
        !!model?.nodes.length && model.nodes.every((n) => !n.position);
      if (unplaced) for (const e of model.edges) e.routing ??= "auto";
      const result = await mermaid.render(
        `atlasweave-${uid}-${ticket}`,
        source,
        unplaced
          ? sizeForImport(model, source, doc, resolveBoardLinkTitle)
          : null,
      );
      if (disposed || ticket !== epoch) return;
      setMarkup(diagram, result.svg);
      const svg = diagram.querySelector("svg");
      prepareSvg(svg, model, result.engine);
      const box = svg.viewBox.baseVal;
      svg.setAttribute("width", box.width);
      svg.setAttribute("height", box.height);
      layout = model
        ? createLayout(svg, model, nodeId, {
            resolveLinkTitle: resolveBoardLinkTitle,
            renderMath: options.renderMath,
          })
        : null;
      $(".atlasweave-empty").hidden = !!model?.nodes.length || !model;
      if (autoFit) fit();
      selectionControls();
      if (editAfter) startText(editAfter, null, { fresh });
    } catch {
      if (ticket === epoch)
        status("Could not render diagram. Check Mermaid source.", true);
    }
  }
  /**
   * `amend` folds the change into the previous history entry, so making an
   * object and typing its first text is one step to undo. `external`: someone
   * else made this change, so it teaches the person nothing about the board.
   */
  function commit(
    next,
    {
      autoFit = false,
      editAfter = null,
      fresh = false,
      amend = false,
      external = false,
    } = {},
  ) {
    if (next === source) return;
    source = next;
    draft = null;
    notice = null;
    if (amend && cursor > 0) cursor--;
    history = history.slice(0, cursor + 1);
    history.push(next);
    cursor++;
    if (history.length > 100) {
      history.shift();
      cursor--;
    }
    const before = model;
    model = parse(source);
    if (!external) guide.note(before, model, { fresh: amend });
    const rendered = render(autoFit, editAfter, fresh);
    persist();
    return rendered;
  }
  function freezePositions(next) {
    if (layout) {
      const positions = layout.positions();
      for (const n of next.nodes)
        if (positions[n.id]) {
          n.position = positions[n.id];
          const at = layout.nodes.get(n.id);
          n.size = { width: at.width, height: at.height };
        }
    }
  }
  /** The model as drawn: every object with the geometry it has on screen. */
  function snapshotModel() {
    const next = structuredClone(model);
    freezePositions(next);
    return next;
  }
  function change(fn, opts) {
    if (disposed) return;
    if (!model) {
      showSource();
      status("This Mermaid syntax is edited as source.", true);
      return;
    }
    const next = snapshotModel();
    try {
      fn(next);
      const text = serialize(next);
      if (
        !parse(text) ||
        next.nodes.length > 300 ||
        next.edges.length > 1000 ||
        text.length > 200000
      )
        throw new Error(
          "Board exceeds supported limits or has invalid geometry",
        );
      commit(text, opts);
    } catch (e) {
      status(e.message, true);
    }
  }
  /** Move between ideas, edit them and add siblings without the pointer. */
  function navigate(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || !layout || !model) return false;
    if (e.key === "Enter" && !selected && tool !== "connect") {
      add("rect");
      return true;
    }
    if (e.key === "Tab" && e.shiftKey && selected) {
      const parent = model.edges.find((edge) => edge.to === selected)?.from;
      if (parent) {
        selected = parent;
        selection = new Set([parent]);
        selectedEdge = null;
        selectionControls();
        reveal(parent);
      }
      return true;
    }
    if (e.key === "Enter" && selected && tool !== "connect") {
      if (e.shiftKey) sibling();
      else startText(selected);
      return true;
    }
    if (e.shiftKey && e.key.toLowerCase() === "t" && selected) {
      tidy();
      return true;
    }
    const side = {
      ArrowRight: "right",
      ArrowLeft: "left",
      ArrowUp: "top",
      ArrowDown: "bottom",
    }[e.key];
    if (!side || e.shiftKey) return false;
    const next = neighbourInDirection(
      [...layout.nodes.values()],
      model.edges,
      selected || [...selection].at(-1),
      side,
    );
    if (next) {
      selection = new Set([next]);
      selected = next;
      selectedEdge = null;
      selectionControls();
      reveal(next);
    }
    return true;
  }
  /** Bring an idea into view with the smallest movement that does it. */
  function reveal(id) {
    const n = layout.nodes.get(id),
      at = toLocal(n),
      margin = 90;
    const nudge = (center, half, length) =>
      half * 2 + margin * 2 > length
        ? length / 2 - center
        : Math.max(0, margin - (center - half)) -
          Math.max(0, center + half - (length - margin));
    const dx = nudge(at.x, (n.width * zoom) / 2, canvas.clientWidth),
      dy = nudge(at.y, (n.height * zoom) / 2, canvas.clientHeight);
    if (!dx && !dy) return;
    pan = { x: pan.x + dx, y: pan.y + dy };
    view();
  }
  function sibling() {
    const edge = model.edges.find((edge) => edge.to === selected);
    if (!edge) {
      status("This idea has no parent. Press Tab to add a child.");
      return;
    }
    const a = layout.nodes.get(edge.from),
      b = layout.nodes.get(edge.to);
    const side =
      edge.fromSide ||
      (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
        ? b.x >= a.x
          ? "right"
          : "left"
        : b.y >= a.y
          ? "bottom"
          : "top");
    child(side, edge.from);
  }
  function setTool(next) {
    hoveredNode = null;
    $(".atlasweave-preview").setAttribute("hidden", "");
    tool = next;
    keyboardConnect = null;
    root.querySelectorAll("[data-tool]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tool === tool);
      b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
    });
    canvas.classList.toggle("atlasweave-connect-tool", next === "connect");
    canvas.classList.toggle("atlasweave-hand-tool", next === "hand");
    placePorts();
    highlight();
  }
  function add(shape, position, frameId, line) {
    finishText();
    hideMenus();
    const id = model ? nextId(model) : null;
    change(
      (m) => {
        const r = canvas.getBoundingClientRect(),
          p =
            position ||
            toWorld(
              r.left + canvas.clientWidth / 2,
              r.top + canvas.clientHeight / 2,
            );
        if (!position)
          while (
            m.nodes.some(
              (n) =>
                n.position &&
                Math.abs(n.position.x - p.x) < 150 &&
                Math.abs(n.position.y - p.y) < 90,
            )
          ) {
            p.x += 35;
            p.y += 100;
          }
        const card = Object.hasOwn(cardTypes, shape)
          ? structuredClone(cardTypes[shape])
          : null;
        m.nodes.push(
          card
            ? { id, ...cardNode(card), position: snapped(p) }
            : {
                id,
                label:
                  shape === "line"
                    ? ""
                    : shape === "text"
                      ? "Text"
                      : shape === "diamond"
                        ? "A decision"
                        : "A new thought",
                ...line,
                shape,
                ...defaultBoxColor,
                position: line ? p : snapped(p),
              },
        );
        if (frameId) m.nodes.find((n) => n.id === frameId)?.members.push(id);
        else updateFrameMembership(m, [id]);
        selected = id;
        selection = new Set([id]);
        selectedEdge = null;
      },
      { editAfter: shape === "line" ? null : id, fresh: true },
    );
    setTool("select");
  }
  const {
    child,
    connect,
    hitNode,
    startConnect,
    previewConnection,
    showGhost,
    startEdgeDrag,
    moveEdge,
    endEdge,
    drawGuides,
    bindQuickAdd,
    bindConnectorHandles,
  } = createConnectorInteractions({
    board: {
      get selection() {
        return selection;
      },
      set selection(value) {
        selection = value;
      },
      get selected() {
        return selected;
      },
      set selected(value) {
        selected = value;
      },
      get selectedEdge() {
        return selectedEdge;
      },
      set selectedEdge(value) {
        selectedEdge = value;
      },
      get hoveredNode() {
        return hoveredNode;
      },
      set hoveredNode(value) {
        hoveredNode = value;
      },
      get layout() {
        return layout;
      },
      get model() {
        return model;
      },
      get drag() {
        return drag;
      },
      set drag(value) {
        drag = value;
      },
      get zoom() {
        return zoom;
      },
      get suppressClick() {
        return suppressClick;
      },
    },
    $,
    doc,
    canvas,
    handles,
    context,
    on,
    preferences,
    getDefaultBoxColor: () => defaultBoxColor,
    snapped,
    finishText: () => finishText(),
    hideMenus,
    selectNode,
    change,
    setTool,
    toLocal,
    toWorld,
    highlight,
    placeControls,
    selectionControls,
  });
  bindQuickAdd();
  function resolveBoardLinkTitle(target) {
    if (target.startsWith("@shape:"))
      return model?.nodes
        .find((n) => n.id === target.slice("@shape:".length))
        ?.label.split("\n")[0];
    return options.resolveLinkTitle?.(target);
  }
  function openBoardLink(target) {
    if (target.startsWith("@shape:")) {
      const id = target.slice("@shape:".length);
      if (!layout?.nodes.has(id))
        return status("The linked shape is unavailable.", true);
      finishText();
      focusIdea(id);
      return;
    }
    options.openLink?.(target);
  }
  function suggestBoardLinks(query) {
    if (!query.startsWith("@")) return options.suggestLinks?.(query) || [];
    const needle = query.slice(1).toLowerCase().trim();
    return model.nodes
      .filter(
        (n) =>
          n.id !== selected &&
          (n.label + " " + n.id).toLowerCase().includes(needle),
      )
      .slice(0, 12)
      .map((n) => ({
        label: n.label.split("\n")[0] || n.id,
        detail: "Shape on this board",
        target: "@shape:" + n.id,
      }));
  }
  /** Where the next duplicate lands. The preview and the edit share this. */
  function duplicatePlan(m) {
    const originals = membersFor(m, selection);
    const nodes = m.nodes.filter((n) => originals.has(n.id));
    const offset = duplicateOffset(
      nodes,
      m.nodes,
      preferences.snapping,
      learnedOffset(lastDuplicate, selection, m.nodes),
    );
    return { originals, nodes, offset };
  }
  function planDuplicate() {
    if (!selection.size || !model || !layout) return null;
    const { nodes, offset } = duplicatePlan(snapshotModel());
    const edge = (axis, size, sign) =>
      nodes.map((n) => n.position[axis] + (sign * n.size[size]) / 2);
    const left = Math.min(...edge("x", "width", -1)),
      right = Math.max(...edge("x", "width", 1)),
      top = Math.min(...edge("y", "height", -1)),
      bottom = Math.max(...edge("y", "height", 1));
    return {
      x: (left + right) / 2 + offset.x,
      y: (top + bottom) / 2 + offset.y,
      width: right - left,
      height: bottom - top,
    };
  }
  function duplicate() {
    settleDrag();
    if (!selection.size) return;
    canvas.focus({ preventScroll: true });
    change((m) => {
      const { originals, nodes, offset } = duplicatePlan(m);
      const { x: dx, y: dy } = offset;
      const owners = frameOwners(m);
      const frameMembers = new Map(
        nodes
          .filter((n) => n.members)
          .map((n) => [
            n.id,
            nodes
              .filter((child) => owners.get(child.id) === n)
              .map((child) => child.id),
          ]),
      );
      const map = new Map();
      for (const n of [...m.nodes])
        if (originals.has(n.id)) {
          const id = nextId(m);
          map.set(n.id, id);
          m.nodes.push({
            ...n,
            id,
            position: { x: n.position.x + dx, y: n.position.y + dy },
            ...(n.shape === "frame" ? { members: frameMembers.get(n.id) } : {}),
          });
        }
      for (const n of m.nodes)
        if ([...map.values()].includes(n.id) && n.members)
          n.members = n.members.map((id) => map.get(id)).filter(Boolean);
      m.edges.push(
        ...m.edges
          .filter((e) => map.has(e.from) && map.has(e.to))
          .map((e) => ({
            ...e,
            from: map.get(e.from),
            to: map.get(e.to),
            ...(e.waypoints
              ? {
                  waypoints: e.waypoints.map((p) => ({
                    x: p.x + dx,
                    y: p.y + dy,
                  })),
                }
              : {}),
          })),
      );
      updateFrameMembership(
        m,
        [...selection]
          .filter((id) => !originals.has(owners.get(id)?.id))
          .map((id) => map.get(id)),
      );
      lastDuplicate = new Map(
        [...selection].map((id) => [
          map.get(id),
          { ...m.nodes.find((n) => n.id === id).position },
        ]),
      );
      selection = new Set([...selection].map((id) => map.get(id)));
      selected = selection.size === 1 ? [...selection][0] : null;
    });
  }
  function removeSelection() {
    if (selection.size) {
      const ids = new Set(selection);
      change((m) => {
        removeNodes(m, ids, { deleteFrameContents: true });
      });
    } else if (selectedEdge !== null)
      change((m) => m.edges.splice(selectedEdge, 1));
    selection.clear();
    selected = null;
    selectedEdge = null;
    selectionControls();
  }
  const cardEditor = createCardEditor({
    doc,
    win,
    root,
    canvas,
    signal: abort.signal,
    renderMath: options.renderMath,
    getZoom: () => zoom,
    toLocal,
    selectCard(id) {
      selection = new Set([id]);
      selectedEdge = null;
      syncSelection();
    },
    selectionControls,
    status,
    change,
  });
  const {
    startText,
    finishText,
    reattachText,
    getEditorSession,
    restoreEditorSession,
    fitText,
    positionEditor,
  } = createTextSession({
    toolbarObstacles,
    toolbarBounds,
    board: {
      get editing() {
        return editing;
      },
      set editing(value) {
        editing = value;
      },
      get selection() {
        return selection;
      },
      set selection(value) {
        selection = value;
      },
      get selected() {
        return selected;
      },
      set selected(value) {
        selected = value;
      },
      get selectedEdge() {
        return selectedEdge;
      },
      set selectedEdge(value) {
        selectedEdge = value;
      },
      get zoom() {
        return zoom;
      },
      set zoom(value) {
        zoom = value;
      },
      get pan() {
        return pan;
      },
      set pan(value) {
        pan = value;
      },
      get layout() {
        return layout;
      },
      get model() {
        return model;
      },
    },
    doc,
    win,
    root,
    canvas,
    diagram,
    signal: abort.signal,
    preferences,
    cardEditor,
    hideMenus,
    toLocal,
    resolveBoardLinkTitle,
    suggestBoardLinks,
    openBoardLink,
    selectionControls,
    view,
    change,
    placeControls,
    onClickAway() {
      clickedAway = Date.now();
    },
    getSource: () => source,
    undo: () => travel(-1),
  });
  bindConnectorHandles();
  const {
    startResize,
    bindPointerEvents,
    bindPointerBlur,
    endDrag,
    settleDrag,
    cancelPointerFrame,
  } = createPointerInteractions({
    board: {
      get drag() {
        return drag;
      },
      set drag(value) {
        drag = value;
      },
      get hoveredNode() {
        return hoveredNode;
      },
      set hoveredNode(value) {
        hoveredNode = value;
      },
      get pan() {
        return pan;
      },
      set pan(value) {
        pan = value;
      },
      get selection() {
        return selection;
      },
      set selection(value) {
        selection = value;
      },
      get selected() {
        return selected;
      },
      set selected(value) {
        selected = value;
      },
      get selectedEdge() {
        return selectedEdge;
      },
      set selectedEdge(value) {
        selectedEdge = value;
      },
      get suppressClick() {
        return suppressClick;
      },
      set suppressClick(value) {
        suppressClick = value;
      },
      get keyboardConnect() {
        return keyboardConnect;
      },
      set keyboardConnect(value) {
        keyboardConnect = value;
      },
      get spacePan() {
        return spacePan;
      },
      set spacePan(value) {
        spacePan = value;
      },
      get tool() {
        return tool;
      },
      get editing() {
        return editing;
      },
      get layout() {
        return layout;
      },
      get model() {
        return model;
      },
      get zoom() {
        return zoom;
      },
    },
    $,
    win,
    root,
    canvas,
    handles,
    transform,
    on,
    openLink: options.openLink?.bind(options),
    preferences,
    cardEditor,
    snapped,
    toWorld,
    finishText,
    hideMenus,
    nodeId,
    selectEdge,
    startEdgeDrag,
    showSource: () => showSource(),
    add,
    startConnect,
    selectNode,
    hitNode,
    placePorts,
    moveEdge,
    previewConnection,
    showGhost,
    snapshotModel,
    revealEdgeHandle,
    drawGuides,
    view,
    syncSelection,
    highlight,
    placeControls,
    selectionControls,
    change,
    endEdge,
    connect,
    child,
    setTool,
    announce,
  });
  bindPointerEvents();
  on(diagram, "click", (e) => {
    if (suppressClick || tool === "hand" || spacePan) return;
    const link = e.target.closest("[data-text-link]");
    if (link) {
      e.preventDefault();
      if (link.dataset.internal === "true")
        openBoardLink(link.dataset.textLink);
      else win.open(link.dataset.textLink, "_blank", "noopener,noreferrer");
      return;
    }
    const edge = e.target.closest("[data-edge]");
    if (edge) selectEdge(Number(edge.dataset.edge));
  });
  function selectedBorderAt(e) {
    const n = layout?.nodes.get(selected);
    if (!n || n.card || n.shape === "frame") return null;
    const p = toWorld(e.clientX, e.clientY),
      dx = Math.abs(p.x - n.x),
      dy = Math.abs(p.y - n.y),
      tolerance = 9 / zoom;
    return dx <= n.width / 2 + tolerance &&
      dy <= n.height / 2 + tolerance &&
      Math.min(Math.abs(dx - n.width / 2), Math.abs(dy - n.height / 2)) <=
        tolerance
      ? n.id
      : null;
  }
  /** The object a press means, including small ones just missed. */
  const nodeAt = (e) => {
    const direct = nodeId(e.target.closest(".node"));
    return layout
      ? pickNode(layout.nodes, toWorld(e.clientX, e.clientY), zoom, direct)
      : direct;
  };
  function editEdgeLabel(edge, e) {
    startText(null, Number(edge.dataset.edge), {
      caret: e.target.closest(
        ".atlasweave-wire-label,.atlasweave-edge-label-bg,.atlasweave-math-label",
      )
        ? { x: e.clientX, y: e.clientY }
        : null,
    });
  }
  /**
   * A double-click asks for a card only where one fits. In the gaps between
   * cards, or right beside a line, it is a missed click on what is there.
   */
  function addAt(p, frameId) {
    const width = 160,
      height = 80;
    const taken = [...(layout?.nodes.values() || [])].some(
      (n) =>
        n.shape !== "frame" &&
        Math.abs(n.x - p.x) < (n.width + width) / 2 &&
        Math.abs(n.y - p.y) < (n.height + height) / 2,
    );
    const beside = layout?.links.some(
      (link) =>
        link.geometry?.points &&
        distanceToRoute(link.geometry.points, p) * zoom < 20,
    );
    if (taken || beside) {
      announce(
        "No room for a new thought here. Double-click an open area, or press R to place one.",
      );
      return;
    }
    add("rect", p, frameId);
  }
  /** The first click of this double-click finished an edit, nothing more. */
  const endedEditing = () => Date.now() - clickedAway < 600;
  on(diagram, "dblclick", (e) => {
    if (cardEditor.active || tool === "hand" || spacePan || suppressClick)
      return;
    e.preventDefault();
    e.stopPropagation();
    const border = selectedBorderAt(e);
    if (border) {
      fitText(border);
      return;
    }
    const edge = e.target.closest("[data-edge]"),
      id = edge ? null : nodeAt(e);
    if (id) {
      const n = layout.nodes.get(id),
        p = toWorld(e.clientX, e.clientY);
      const atEdge =
        Math.min(
          Math.abs(p.x - (n.x - n.width / 2)),
          Math.abs(p.x - (n.x + n.width / 2)),
          Math.abs(p.y - (n.y - n.height / 2)),
          Math.abs(p.y - (n.y + n.height / 2)),
        ) <
        8 / zoom;
      if (n.shape === "frame" && p.y > n.y - n.height / 2) {
        if (!endedEditing()) addAt(p, id);
      } else if (atEdge && !n.card && n.shape !== "frame") fitText(id);
      else if (n.card?.type === "table") {
        const cell = e.target.closest("td,th");
        cardEditor.editCard(n, cell?.parentElement.rowIndex, cell?.cellIndex);
      } else startText(id);
    } else if (edge) editEdgeLabel(edge, e);
    else if (model && !endedEditing()) addAt(toWorld(e.clientX, e.clientY));
  });
  on(diagram, "keydown", (e) => {
    if (e.key !== "Enter") return;
    const link = e.target.closest("[data-text-link]");
    if (link) {
      link.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
      e.preventDefault();
      return;
    }
    const edge = e.target.closest("[data-edge]");
    if (edge) {
      e.preventDefault();
      startText(null, Number(edge.dataset.edge));
      return;
    }
    const id = nodeId(e.target.closest(".node"));
    if (id) {
      e.preventDefault();
      if (tool === "connect") {
        if (keyboardConnect) connect(keyboardConnect, id);
        else {
          keyboardConnect = id;
          highlight();
        }
      } else startText(id);
    }
  });
  on(canvas, "dblclick", (e) => {
    const border = selectedBorderAt(e);
    if (border) {
      e.preventDefault();
      fitText(border);
      return;
    }
    if (
      cardEditor.active ||
      e.target.closest(".node,[data-edge],.atlasweave-live-host") ||
      !model
    )
      return;
    // A press on a label captures the pointer, so ask what is really there.
    const target = doc.elementFromPoint(e.clientX, e.clientY);
    const edge = diagram.contains(target) && target.closest("[data-edge]");
    if (edge) {
      editEdgeLabel(edge, { target, clientX: e.clientX, clientY: e.clientY });
      return;
    }
    const id = nodeAt(e);
    if (id && layout.nodes.get(id).shape !== "frame") startText(id);
    else if (!endedEditing()) addAt(toWorld(e.clientX, e.clientY));
  });
  bindSelectionActions();
  bindWheel();
  function travel(delta) {
    finishText(true);
    settleDrag();
    if (cursor + delta < 0 || cursor + delta >= history.length) return;
    const before = model;
    cursor += delta;
    source = history[cursor];
    draft = null;
    hideMenus();
    model = parse(source);
    const summary =
      delta < 0
        ? summarizeChange(model, before)
        : summarizeChange(before, model);
    // Leave what changed selected, so the eye lands on it.
    selection = new Set(
      summary.ids.filter((id) => model?.nodes.some((n) => n.id === id)),
    );
    selected = selection.size === 1 ? [...selection][0] : null;
    selectedEdge =
      summary.edge !== null && model?.edges[summary.edge] ? summary.edge : null;
    render();
    announce(`${delta < 0 ? "Undid" : "Redid"}: ${summary.text}`);
    persist();
  }
  function setTitle(next) {
    title = next;
    $(".atlasweave-board-name").textContent = title;
    $(".atlasweave-title").textContent = title;
  }
  const clipboard = createClipboardController({
    doc,
    win,
    root,
    canvas,
    diagram,
    modal,
    $,
    on,
    uid,
    options,
    board: {
      get source() {
        return source;
      },
      get model() {
        return model;
      },
      get layout() {
        return layout;
      },
      get editing() {
        return editing;
      },
      get selectedEdge() {
        return selectedEdge;
      },
      get selection() {
        return selection;
      },
      get snapping() {
        return preferences.snapping;
      },
      get title() {
        return title;
      },
      get epoch() {
        return epoch;
      },
      set selection(value) {
        selection = value;
      },
      set selectedEdge(value) {
        selectedEdge = value;
      },
      set epoch(value) {
        epoch = value;
      },
    },
    cardEditor,
    finishText,
    hideMenus,
    commit,
    change,
    toWorld,
    status,
    nodeId,
    selectNode,
    selectEdge,
    freezePositions,
    getDefaultBoxColor: () => defaultBoxColor,
  });
  const { pasteText, pasteFromClipboard, copyVisual, download } = clipboard;
  const sourceDialog = createSourceDialog({
    $,
    modal,
    canvas,
    on,
    finishText,
    hideMenus,
    getDraft: () => draft,
    setDraft: (value) => {
      draft = value;
    },
    getSource: () => source,
    getModel: () => model,
    clearSelection() {
      selection.clear();
      selected = null;
      selectedEdge = null;
    },
    commit,
    pasteText,
    fixedTitle: options.fixedTitle,
    setTitle,
    status,
  });
  const { showSource, closeSource, applySource } = sourceDialog;
  on($(".atlasweave-title"), "click", () => {
    const b = $(".atlasweave-title"),
      input = doc.createElement("input");
    input.className = "atlasweave-title-input";
    input.value = title;
    input.setAttribute("aria-label", "Board name");
    b.hidden = true;
    b.after(input);
    let ended = false;
    const finish = async (cancel) => {
      if (ended) return;
      ended = true;
      const next = input.value.trim();
      input.remove();
      b.hidden = false;
      if (cancel || !next || next === title) return;
      try {
        if (/[\\/:*?"<>|]/.test(next))
          throw new Error("Choose a name without file path characters.");
        await options.rename?.(next);
        title = next;
        b.textContent = title;
        $(".atlasweave-board-name").textContent = title;
        if (!options.rename) persist();
      } catch (e) {
        status(e.message, true);
      }
    };
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") finish(false);
      if (e.key === "Escape") finish(true);
    });
    input.addEventListener("blur", () => finish(false));
    input.focus();
    input.select();
  });
  clipboard.bind();
  clipboard.bindContextMenu();
  function frameSelection() {
    if (!selection.size) {
      status("Select shapes to place in a frame.");
      return;
    }
    canvas.focus();
    change((m) => {
      const id = nextId(m);
      createFrame(m, { id, ids: [...selection] });
      selection = new Set([id]);
      selected = id;
      selectedEdge = null;
    });
  }
  const actions = {
    counter: () =>
      setTextPreferences({
        counterEnabled: !preferences.textPreferences.counterEnabled,
      }),
    support: () =>
      win.open(
        "https://ko-fi.com/theprasanjitsahoo",
        "_blank",
        "noopener,noreferrer",
      ),
    frame: frameSelection,
    settings: () => options.openSettings?.(),
    "copy-png": () => copyVisual("png"),
    "copy-svg": () => copyVisual("svg"),
    paste: () => pasteFromClipboard(),
    present: () => {
      presentIndex = Math.max(
        0,
        orderedPresentationNodes(model).findIndex((n) => n.id === selected),
      );
      present();
    },
    next: () => present(1),
    previous: () => present(-1),
    "exit-present": exitPresent,
    snap: () => setSnap(!preferences.snapping),
    grid: () => setAppearance({ showGrid: root.dataset.grid !== "true" }),
    light: () => setTheme("light"),
    dark: () => setTheme("dark"),
    more: () => {
      finishText();
      more.hidden = !more.hidden;
      palette.hidden = true;
      $("[data-action=more]").setAttribute(
        "aria-expanded",
        String(!more.hidden),
      );
    },
    new: () => options.newBoard?.(),
    guide: () => {
      finishText();
      hideMenus();
      guide.show();
    },
    "close-guide": guide.close,
    source: () => showSource(false),
    "close-source": closeSource,
    "apply-source": applySource,
    arrange: () => {
      hideMenus();
      change(
        (m) => {
          if (m.nodes.some((n) => n.shape === "frame"))
            throw new Error(
              "Arrange frames or their members with the selection controls.",
            );
          for (const n of m.nodes) delete n.position;
          for (const e of m.edges) {
            delete e.waypoints;
            delete e.labelOffset;
            delete e.labelAt;
          }
        },
        { autoFit: true },
      );
    },
    export: () => {
      finishText();
      download();
      hideMenus();
    },
    import: () => $(".atlasweave-file").click(),
    "import-file": () => $(".atlasweave-file").click(),
    fit,
    in: () => scale(1.1, undefined, undefined, true),
    out: () => scale(1 / 1.1, undefined, undefined, true),
    undo: () => travel(-1),
    redo: () => travel(1),
  };
  on(root, "click", (e) => {
    const background = e.target.closest("button[data-background]")?.dataset
      .background;
    if (background) setAppearance({ background });
    const action = e.target.closest("[data-action]")?.dataset.action;
    if (action === "shapes") {
      const menu = $(".atlasweave-shape-menu");
      const open = menu.hidden;
      hideMenus();
      menu.hidden = !open;
      $("[data-action=shapes]").setAttribute("aria-expanded", String(open));
    }
    if (!e.isTrusted && ["paste", "copy-png", "copy-svg"].includes(action))
      return;
    if (action) actions[action]?.();
    const t = e.target.closest("[data-tool]")?.dataset.tool;
    if (t) {
      finishText();
      hideMenus();
      setTool(t);
    }
  });
  sourceDialog.bind();
  on(
    win,
    "keydown",
    (e) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "d" &&
        root.contains(e.target) &&
        !e.target.closest("textarea,input,select,[contenteditable=true]") &&
        !editing &&
        !cardEditor.active &&
        modal.hidden &&
        selection.size
      ) {
        e.preventDefault();
        e.stopPropagation();
        // Holding the key repeats; one copy per deliberate press.
        if (!e.repeat) duplicate();
      }
    },
    { capture: true },
  );
  on(root, "keydown", (e) => {
    if (presenting && ["ArrowRight", "ArrowLeft", "Escape"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "Escape") exitPresent();
      else present(e.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (e.key === "Escape" && !editing) {
      e.preventDefault();
      if (!modal.hidden) {
        closeSource();
        return;
      }
      if (drag) {
        endDrag(e, true);
        return;
      }
      hideMenus();
      selection.clear();
      selected = null;
      selectedEdge = null;
      setTool("select");
      selectionControls();
      return;
    }
    if (!modal.hidden) {
      if (e.key === "Tab") {
        e.preventDefault();
        const controls = [
          ...modal.querySelectorAll("button,textarea,select"),
        ].filter((el) => !el.disabled && !el.hidden);
        const i = controls.indexOf(doc.activeElement);
        controls[
          (i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length
        ].focus();
      }
      return;
    }
    if (
      /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
      e.target.isContentEditable ||
      e.isComposing
    )
      return;
    const onBoard = canvas.contains(e.target);
    if (onBoard && !e.defaultPrevented && navigate(e)) {
      e.preventDefault();
      return;
    }
    if (e.key === "Tab" && !e.shiftKey && selected && onBoard) {
      e.preventDefault();
      child();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "c") {
      e.preventDefault();
      e.stopPropagation();
      if (e.isTrusted) copyVisual(e.altKey ? "svg" : "png");
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "0") {
      e.preventDefault();
      fit();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.stopPropagation();
      travel(e.shiftKey ? 1 : -1);
      return;
    }
    if (
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      e.shiftKey &&
      (e.key === ">" || e.code === "Period")
    ) {
      e.preventDefault();
      frameSelection();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "g") {
      e.preventDefault();
      e.stopPropagation();
      frameSelection();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      e.stopPropagation();
      duplicate();
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSelection();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      selection = new Set(model?.nodes.map((n) => n.id) || []);
      selectedEdge = null;
      selectionControls();
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      spacePan = true;
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = {
      r: "rect",
      d: "diamond",
      o: "round",
      c: "connect",
      t: "text",
      l: "line",
      b: "table",
      k: "code",
      m: "latex",
      v: "select",
      h: "hand",
    }[e.key.toLowerCase()];
    if (t) {
      e.preventDefault();
      setTool(t);
    }
  });
  on(win, "keyup", (e) => {
    if (e.key === " ") spacePan = false;
  });
  bindPointerBlur();
  const resize = new ResizeObserver(() => {
    placeControls();
    cardEditor.position();
  });
  resize.observe(canvas);
  setTool("select");
  const mounted = Promise.resolve(render(true)).then(() =>
    restoreEditorSession(options.editorSession),
  );
  const liveEdits = createLiveEdits({
    board: {
      parse,
      get source() {
        return source;
      },
      get model() {
        return model;
      },
      get layout() {
        return layout;
      },
      get editing() {
        return editing;
      },
      get cardEditing() {
        return cardEditor.active ? selected : null;
      },
      get presenting() {
        return presenting;
      },
      get disposed() {
        return disposed;
      },
      get selection() {
        return selection;
      },
      set selection(value) {
        selection = value;
      },
      get selected() {
        return selected;
      },
      set selected(value) {
        selected = value;
      },
      get selectedEdge() {
        return selectedEdge;
      },
      set selectedEdge(value) {
        selectedEdge = value;
      },
      get hoveredNode() {
        return hoveredNode;
      },
      set hoveredNode(value) {
        hoveredNode = value;
      },
      get keyboardConnect() {
        return keyboardConnect;
      },
      set keyboardConnect(value) {
        keyboardConnect = value;
      },
    },
    win,
    canvas,
    // A drag, or source text that would replace the whole board on Apply.
    isBusy: () => !!drag || !modal.hidden,
    ready: () => mounted,
    commit: (next) => commit(next, { external: true }),
    flush: () => saveQueue.flush(),
    fit,
    isFitted,
    toLocal,
    announce,
  });
  return {
    destroy() {
      cardEditor.close();
      finishText();
      win.clearTimeout(viewTimer);
      options.onViewport?.({ zoom, pan: { ...pan } });
      disposed = true;
      cancelPointerFrame();
      resize.disconnect();
      abort.abort();
      setMarkup(root, "");
    },
    getEditorSession,
    setTextPreferences: (patch) => setTextPreferences(patch, false),
    setAppearance: (patch) => setAppearance(patch, false),
    setDefaultBoxColor: (fill) => {
      defaultBoxColor = thoughtColor(fill);
    },
    setSnap: (value) => setSnap(value, false),
    setTheme: (theme) => setTheme(theme, false),
    setGuide: guide.sync,
    showGuide: guide.show,
    focusNode: focusIdea,
    snapshot: () => ({
      selectedNodes: [...selection],
      selectedEdge,
      editing: editing
        ? { node: editing.id || null, edge: editing.edgeIndex ?? null }
        : cardEditor.active
          ? { node: selected, edge: null }
          : null,
      viewport: { zoom, pan },
    }),
    applyLive: liveEdits.apply,
    getSource: () => source,
    async flush() {
      const session = getEditorSession();
      finishText();
      await saveQueue.flush();
      if ((session.id || session.edgeIndex != null) && !disposed) {
        await render(false);
        restoreEditorSession(session);
      }
    },
    setTitle,
  };
}
