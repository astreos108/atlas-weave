import { setMarkup, appendMarkup } from "../markup.js";
import { button, icon } from "../icons.js";
import { createSizeScrubber } from "../size-scrubber.js";
import { menuItem, menuKeys } from "./popup-menu.js";
import { placeToolbar } from "./toolbar-placement.js";
import {
  convertShape,
  insertOnConnection,
  previewInsertion,
  separateThoughts,
  splitThoughts,
  tidyBranch,
} from "../domain/branches.js";
import { nextId } from "../model.js";
import {
  applyConnectorColor,
  CONNECTOR_COLORS,
  SHAPE_COLORS,
} from "../appearance.js";
import {
  arrangeNodes,
  matchSizes,
  reverseConnector,
  membersFor,
  FRAME_TITLE_SPACE,
} from "../domain/board-actions.js";
import { cardNode, clipboardCard, validCard } from "../content-card.js";
const ARRANGEMENTS = [
  ["left", "Align left", "arrange-left"],
  ["center", "Align centers", "arrange-center"],
  ["right", "Align right", "arrange-right"],
  ["top", "Align top", "arrange-top"],
  ["middle", "Align middles", "arrange-middle"],
  ["bottom", "Align bottom", "arrange-bottom"],
  ["distribute-x", "Distribute horizontally", "distribute-x"],
  ["distribute-y", "Distribute vertically", "distribute-y"],
];
/** Below this many screen pixels, handles would cover the shape itself. */
const SMALL = 60;
/** Room beside a selected shape for its ports and quick-add buttons. */
const HANDLE_ROOM = 40;
const hasText = (n) => !n.card && n.shape !== "line";
export function createSelectionControls({
  board,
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
  updateMinimap,
  isCardEditing,
  startText,
  change,

  duplicate,
  planDuplicate,
  removeSelection,
  showGhost,
  getDefaultBoxColor,
  snapshotModel,
}) {
  const menu = $(".atlasweave-selection-menu");
  function syncSelection() {
    board.selection = new Set(
      [...board.selection].filter((id) =>
        board.model?.nodes.some((n) => n.id === id),
      ),
    );
    board.selected =
      board.selection.size === 1 ? [...board.selection][0] : null;
  }
  function selectionBox() {
    if (!board.layout || !board.selection.size) return null;
    const ns = [...board.selection]
      .map((id) => board.layout.nodes.get(id))
      .filter(Boolean);
    if (!ns.length) return null;
    const x = Math.min(...ns.map((n) => n.x - n.width / 2)),
      y = Math.min(...ns.map((n) => n.y - n.height / 2)),
      right = Math.max(...ns.map((n) => n.x + n.width / 2)),
      bottom = Math.max(...ns.map((n) => n.y + n.height / 2));
    return { x, y, width: right - x, height: bottom - y };
  }
  function highlight() {
    const visibleSelection = board.model
      ? membersFor(board.model, board.selection, board.layout?.nodes)
      : board.selection;
    diagram.querySelectorAll(".node").forEach((el) => {
      const id = nodeId(el);
      el.classList.toggle("atlasweave-selected", visibleSelection.has(id));
      el.classList.toggle(
        "atlasweave-target",
        board.drag?.target === id || board.keyboardConnect === id,
      );
      el.setAttribute("tabindex", "0");
      el.setAttribute("role", "button");
      el.setAttribute(
        "aria-label",
        `Edit ${board.model?.nodes.find((n) => n.id === id)?.label || "shape"}`,
      );
    });
    diagram
      .querySelectorAll("[data-edge]")
      .forEach((el) =>
        el.classList.toggle(
          "atlasweave-selected-edge",
          Number(el.dataset.edge) === board.selectedEdge,
        ),
      );
  }
  function placePorts() {
    const n = board.layout?.nodes.get(board.hoveredNode || board.selected);
    handles.hidden =
      !n ||
      n.shape === "text" ||
      // Frames connect at the border under the pointer, not when selected.
      (n.shape === "frame" && board.hoveredNode !== n.id) ||
      !!board.editing ||
      !!board.drag ||
      board.presenting ||
      board.tool === "hand";
    if (handles.hidden) return;
    const crowded = (p) =>
      [...board.layout.nodes.values()].some(
        (other) =>
          other.id !== n.id &&
          other.shape !== "frame" &&
          Math.abs(p.x - other.x) <= other.width / 2 + 10 / board.zoom &&
          Math.abs(p.y - other.y) <= other.height / 2 + 10 / board.zoom,
      );
    // On small shapes the ports step outside so the body stays draggable.
    const out = Math.min(n.width, n.height) * board.zoom < SMALL ? 6 : 0;
    for (const [side, point] of Object.entries({
      top: { x: n.x, y: n.y - n.height / 2 },
      right: { x: n.x + n.width / 2, y: n.y },
      bottom: { x: n.x, y: n.y + n.height / 2 },
      left: { x: n.x - n.width / 2, y: n.y },
    })) {
      const at = toLocal(point);
      const normal = {
        top: [0, -1],
        right: [1, 0],
        bottom: [0, 1],
        left: [-1, 0],
      }[side];
      const p = { x: at.x + normal[0] * out, y: at.y + normal[1] * out };
      const b = handles.querySelector(`[data-port=${side}]`);
      b.dataset.owner = n.id;
      b.style.left = `${p.x}px`;
      b.style.top = `${p.y}px`;
      const q = handles.querySelector(`[data-quick-add=${side}]`);
      q.dataset.owner = n.id;
      q.style.left = `${p.x + normal[0] * 28}px`;
      q.style.top = `${p.y + normal[1] * 28}px`;
      // Never sit on top of a neighbour someone may be reaching for.
      q.hidden =
        n.shape === "frame" ||
        crowded({
          x: point.x + (normal[0] * 28) / board.zoom,
          y: point.y + (normal[1] * 28) / board.zoom,
        });
    }
  }
  /** Screen rectangles a floating toolbar must leave visible. */
  function toolbarObstacles(selection = board.selection) {
    const boxes = [];
    const add = (x, y, width, height) => {
      const at = toLocal({ x, y });
      boxes.push({
        ...at,
        width: width * board.zoom,
        height: height * board.zoom,
      });
    };
    for (const n of board.layout.nodes.values()) {
      const x = n.x - n.width / 2,
        y = n.y - n.height / 2;
      // A frame is mostly empty: its members count, and so does its title.
      if (n.shape === "frame")
        add(
          x,
          y - FRAME_TITLE_SPACE,
          Math.min(n.width, (n.label?.length || 0) * 9 + 24),
          FRAME_TITLE_SPACE,
        );
      else if (!selection.has(n.id)) add(x, y, n.width, n.height);
    }
    for (const link of board.layout.links) {
      if (!link.edge.label || !link.labelBox) continue;
      const b = link.labelBox.getBBox();
      add(b.x, b.y, b.width, b.height);
    }
    // Controls that stay in place, in the same coordinates as the canvas.
    for (const el of [
      $(".atlasweave-zoom"),
      $(".atlasweave-title"),
      $(".atlasweave-guide"),
    ])
      if (el?.offsetWidth)
        boxes.push({
          x: el.offsetLeft,
          y: el.offsetTop,
          width: el.offsetWidth,
          height: el.offsetHeight,
        });
    return boxes;
  }
  function toolbarBounds() {
    const left = $(".atlasweave-toolbar"),
      start = left?.offsetWidth ? left.offsetLeft + left.offsetWidth + 10 : 10;
    return {
      x: start,
      y: 10,
      width: canvas.clientWidth - start - 10,
      height: canvas.clientHeight - 20,
    };
  }
  /** The selection itself, and the ports and plus buttons at its middles. */
  function clearance(own, room) {
    const reach = 20,
      x = own.x + own.width / 2 - reach,
      y = own.y + own.height / 2 - reach;
    return [
      own,
      {
        x,
        y: own.y - room,
        width: 2 * reach,
        height: own.height + 2 * room,
      },
      {
        x: own.x - room,
        y,
        width: own.width + 2 * room,
        height: 2 * reach,
      },
    ];
  }
  let settled = null;
  /** Put the selection toolbar beside `own`, clear of everything else. */
  function placeContext(own, room) {
    const size = { width: context.offsetWidth, height: context.offsetHeight },
      x = own.x + own.width / 2 - size.width / 2,
      above = own.y - room - size.height,
      below = own.y + own.height + room,
      key = `${[...board.selection].join()}|${board.selectedEdge}`;
    const at = placeToolbar({
      size,
      wanted: [
        { x, y: above },
        { x, y: below },
      ],
      obstacles: [...toolbarObstacles(), ...clearance(own, room)],
      bounds: toolbarBounds(),
      previous:
        settled?.key === key
          ? { x: own.x + settled.dx, y: own.y + settled.dy }
          : null,
    });
    settled = { key, dx: at.x - own.x, dy: at.y - own.y };
    context.style.left = `${at.x + size.width / 2}px`;
    context.style.top = `${at.y}px`;
    return { ...at, ...size };
  }
  function placeControls() {
    // First, because toolbars keep clear of the map.
    updateMinimap();
    drawEdgeControls();
    const resizers = $(".atlasweave-resizers"),
      frame = $(".atlasweave-selection-bounds");
    if (
      board.editing ||
      isCardEditing() ||
      board.drag?.moved ||
      !board.layout
    ) {
      context.hidden = true;
      handles.hidden = true;
      resizers.hidden = true;
      frame.hidden = true;
      return;
    }
    const n = board.layout.nodes.get(board.selected),
      box = selectionBox();
    let own,
      room = HANDLE_ROOM;
    placePorts();
    resizers.hidden = !n || (!!n.card && n.card.type !== "code");
    frame.hidden = !box;
    if (box) {
      const topLeft = toLocal({ x: box.x, y: box.y }),
        bottomRight = toLocal({ x: box.x + box.width, y: box.y + box.height });
      own = {
        ...topLeft,
        width: bottomRight.x - topLeft.x,
        height: bottomRight.y - topLeft.y,
      };
      for (const [key, value] of Object.entries({
        left: topLeft.x,
        top: topLeft.y,
        width: bottomRight.x - topLeft.x,
        height: bottomRight.y - topLeft.y,
      }))
        frame.style[key] = `${value}px`;
    }
    if (n) {
      const top = toLocal({ x: n.x, y: n.y - n.height / 2 }),
        bottom = toLocal({ x: n.x, y: n.y + n.height / 2 }),
        left = toLocal({ x: n.x - n.width / 2, y: n.y }),
        right = toLocal({ x: n.x + n.width / 2, y: n.y });
      for (const [corner, p] of Object.entries({
        n: { x: top.x, y: top.y },
        e: { x: right.x, y: right.y },
        s: { x: bottom.x, y: bottom.y },
        w: { x: left.x, y: left.y },
        nw: toLocal({ x: n.x - n.width / 2, y: n.y - n.height / 2 }),
        ne: toLocal({ x: n.x + n.width / 2, y: n.y - n.height / 2 }),
        se: toLocal({ x: n.x + n.width / 2, y: n.y + n.height / 2 }),
        sw: toLocal({ x: n.x - n.width / 2, y: n.y + n.height / 2 }),
      })) {
        const b = resizers.querySelector(`[data-resize=${corner}]`);
        b.hidden = n.shape === "text" && !["e", "w"].includes(corner);
        // Grips lean outward so pressing the body always means "move".
        const small = Math.min(n.width, n.height) * board.zoom < SMALL;
        const lean = corner.length === 1 ? (small ? 6 : 3) : small ? 5 : 0;
        const dx = corner.includes("e") ? 1 : corner.includes("w") ? -1 : 0,
          dy = corner.includes("s") ? 1 : corner.includes("n") ? -1 : 0;
        b.style.left = `${p.x + dx * lean}px`;
        b.style.top = `${p.y + dy * lean}px`;
        if (corner.length === 1) {
          if (["n", "s"].includes(corner))
            b.style.width = `${Math.max(38, n.width * board.zoom - 20)}px`;
          else b.style.height = `${Math.max(38, n.height * board.zoom - 20)}px`;
        }
      }
    } else if (board.selectedEdge !== null) {
      const link = board.layout.links[board.selectedEdge];
      if (link?.geometry) {
        const points = (link.geometry.points || [link.geometry.label]).map(
          toLocal,
        );
        const xs = points.map((p) => p.x),
          ys = points.map((p) => p.y),
          x = Math.min(...xs),
          y = Math.min(...ys);
        own = {
          x,
          y,
          width: Math.max(...xs) - x,
          height: Math.max(...ys) - y,
        };
        room = 18;
      }
    }
    if (!own) {
      context.hidden = true;
      return;
    }
    context.hidden = false;
    const bar = placeContext(own, room);
    if (!palette.hidden) {
      const size = {
          width: palette.offsetWidth,
          height: palette.offsetHeight,
        },
        x = bar.x + bar.width / 2 - size.width / 2;
      // Colors open away from the shape they change.
      const at = placeToolbar({
        size,
        wanted: [
          { x, y: bar.y + bar.height + 6 },
          { x, y: bar.y - size.height - 6 },
        ],
        obstacles: [...toolbarObstacles(), bar, own],
        bounds: toolbarBounds(),
      });
      palette.style.left = `${at.x + size.width / 2}px`;
      palette.style.top = `${at.y}px`;
    }
    if (!menu.hidden) placeMenu();
  }
  let menuOwner = null;
  function placeMenu() {
    const b = menuOwner?.getBoundingClientRect(),
      r = canvas.getBoundingClientRect();
    if (!b?.width) {
      closeMenu(false);
      return;
    }
    const left = b.left - r.left + b.width / 2 - menu.offsetWidth / 2;
    menu.style.left = `${Math.max(8, Math.min(r.width - menu.offsetWidth - 8, left))}px`;
    const under = b.bottom - r.top + 8;
    menu.style.top = `${under + menu.offsetHeight > r.height ? b.top - r.top - menu.offsetHeight - 8 : under}px`;
  }
  function closeMenu(refocus = true) {
    if (menu.hidden) return;
    menu.hidden = true;
    menuOwner?.setAttribute("aria-expanded", "false");
    if (refocus) menuOwner?.focus();
    menuOwner = null;
  }
  function openMenu(owner, label, items) {
    if (menuOwner === owner) return closeMenu();
    closeMenu(false);
    palette.hidden = true;
    menuOwner = owner;
    owner.setAttribute("aria-expanded", "true");
    menu.setAttribute("aria-label", label);
    menu.replaceChildren(
      ...items.map(({ label, name, checked, run }) => {
        const item = menuItem(doc, {
          role: checked === undefined ? "menuitem" : "menuitemradio",
          label,
          markup: icon(name),
          checked,
        });
        item.addEventListener("click", () => {
          closeMenu(false);
          canvas.focus({ preventScroll: true });
          run();
        });
        return item;
      }),
    );
    menu.hidden = false;
    placeMenu();
    (
      menu.querySelector('[aria-checked="true"]') || menu.firstElementChild
    ).focus();
  }
  const chosen = () =>
    board.model.nodes.filter((n) => board.selection.has(n.id));
  /** One value for the whole selection, or null when it is mixed. */
  const common = (nodes, read) =>
    new Set(nodes.map(read)).size === 1 ? read(nodes[0]) : null;
  function fitted(node) {
    // Growing boxes keep all their text visible after a size change.
    if (node.sizing || ["frame", "text"].includes(node.shape) || !node.size)
      return;
    const height = board.layout.neededHeight({ ...node, ...node.size });
    if (height > node.size.height) {
      node.position = {
        x: node.position.x,
        y: node.position.y + (height - node.size.height) / 2,
      };
      node.size = { width: node.size.width, height };
    }
  }
  /** Same thought, same place, different outline. */
  function reshape(shape) {
    const id = board.selected;
    const n = board.layout.nodes.get(id);
    const size =
      (n.shape === "text") !== (shape === "text")
        ? board.layout.fitText(id, { shape })
        : null;
    change((m) => convertShape(m, id, shape, size));
  }
  const node = () => board.model.nodes.find((n) => n.id === board.selected),
    edge = () => board.model.edges[board.selectedEdge],
    changeEdge = (fn) => change((m) => fn(m.edges[board.selectedEdge]));
  /** Menus whose choices are symbols; the words live in tips and labels. */
  const pickers = {
    shape: {
      label: "Shape type",
      // A connected shape cannot turn into a plain label.
      choices: () =>
        [
          ["rect", "Card", "rect"],
          ["round", "Pill", "round"],
          ["diamond", "Decision", "diamond"],
          ["text", "Label", "text"],
        ].filter(
          ([shape]) =>
            shape !== "text" ||
            !board.model.edges.some(
              (e) => e.from === board.selected || e.to === board.selected,
            ),
        ),
      value: () => node().shape,
      pick: reshape,
    },
    sizing: {
      label: "Text sizing",
      choices: () => [
        ["grow", "Grow the box to fit the text", "size-grow"],
        ["fit", "Resize the text to fit the box", "size-fit"],
        ["fixed", "Keep both sizes and shorten long text", "size-fixed"],
      ],
      value: () => node().sizing || "grow",
      pick: (sizing) =>
        change((m) => {
          const n = m.nodes.find((n) => n.id === board.selected);
          if (sizing === "grow") {
            delete n.sizing;
            fitted(n);
          } else n.sizing = sizing;
        }),
    },
    direction: {
      label: "Connector direction",
      choices: () => [
        ["one", "One-way", "arrow-one"],
        ["both", "Two-way", "arrow-both"],
      ],
      value: () => (edge().bidirectional ? "both" : "one"),
      pick: (direction) =>
        changeEdge((e) => {
          if (direction === "both") e.bidirectional = true;
          else delete e.bidirectional;
        }),
    },
    routing: {
      label: "Connector routing",
      choices: () => [
        ["auto", "Automatic, around cards", "route-auto"],
        ["straight", "Straight", "route-straight"],
        ["orthogonal", "Right angle", "route-elbow"],
      ],
      value: () => edge().routing || "straight",
      pick: (routing) =>
        changeEdge((e) => {
          e.routing = routing;
          delete e.waypoints;
        }),
    },
    labelWidth: {
      label: "Connection label width",
      choices: () => [
        [0, "Automatic", "width-auto"],
        [100, "Narrow", "width-100"],
        [160, "Medium", "width-160"],
        [240, "Wide", "width-240"],
        [320, "Extra wide", "width-320"],
      ],
      value: () => edge().labelWidth || 0,
      pick: (width) =>
        changeEdge((e) => {
          if (width) e.labelWidth = width;
          else delete e.labelWidth;
        }),
    },
  };
  const picker = (name) =>
    `<button type="button" class="atlasweave-picker" data-pick="${name}" aria-haspopup="menu" aria-expanded="false"></button>`;
  function showPicked(b) {
    const { label, choices, value } = pickers[b.dataset.pick],
      current = value(),
      // A width dragged by hand sits between the named ones.
      [, name, symbol] = choices().find(([choice]) => choice === current) || [
        null,
        `${current} px`,
        "width-160",
      ];
    b.title = `${label}: ${name}`;
    b.setAttribute("aria-label", b.title);
    setMarkup(b, icon(symbol) + icon("down"));
  }
  function openPicker(b) {
    const { label, choices, value, pick } = pickers[b.dataset.pick],
      current = value();
    openMenu(
      b,
      label,
      choices().map(([choice, label, name]) => ({
        label,
        name,
        checked: choice === current,
        run: () => choice !== current && pick(choice),
      })),
    );
  }
  function addTextSize() {
    const nodes = chosen().filter(hasText);
    if (nodes.length < 2) return;
    const { field } = createSizeScrubber(doc, {
      label: "Selected text size",
      className: "atlasweave-selection-font",
      on,
      value: common(nodes, (n) => n.textSize || 16),
      onCommit: (size) => {
        const ids = new Set(nodes.map((n) => n.id));
        change((m) => {
          for (const node of m.nodes)
            if (ids.has(node.id)) {
              node.textSize = size;
              fitted(node);
            }
        });
      },
    });
    context.querySelector(".atlasweave-selection-count").after(field);
  }
  function selectionControls() {
    palette.hidden = true;
    closeMenu(false);
    syncSelection();
    const n = board.model?.nodes.find((n) => n.id === board.selected);
    setMarkup(
      context,
      n?.card
        ? `${n.card.type === "table" ? '<button aria-label="Table color" title="Table color" data-selection="color"><span class="atlasweave-color-dot"></span></button>' : ""}${button("text", "Edit card content", 'data-selection="text"')}<i></i>${button("duplicate", "Duplicate card (⌘D)", 'data-selection="duplicate"')}${button("trash", "Delete card", 'data-selection="delete"')}`
        : n
          ? `${button("text", "Edit text", 'data-selection="text"')}<button aria-label="Shape color" title="Shape color" data-selection="color"><span class="atlasweave-color-dot"></span></button>${picker("shape")}${picker("sizing")}<i></i>${button("duplicate", "Duplicate shape (⌘D)", 'data-selection="duplicate"')}${button("trash", "Delete shape", 'data-selection="delete"')}`
          : board.selectedEdge !== null
            ? `${button("text", "Edit connection label", 'data-selection="edge-text"')}${button("insert", "Insert idea into connection", 'data-selection="insert"')}<button aria-label="Connection color" title="Connection color" data-selection="color"><span class="atlasweave-color-dot"></span></button><i></i>${picker("direction")}${button("reverse", "Reverse connector", 'data-selection="reverse-edge"')}${picker("routing")}<i></i>${picker("labelWidth")}<select aria-label="Connection text size" title="Label text size" class="atlasweave-edge-font"><option value="13">13 px</option><option value="16">16 px</option><option value="20">20 px</option><option value="24">24 px</option><option value="32">32 px</option></select><i></i>${button("arrange", "Reset connector route", 'data-selection="reset-route"')}${button("trash", "Delete connection", 'data-selection="delete"')}`
            : board.selection.size > 1
              ? `<span class="atlasweave-selection-count">${board.selection.size} shapes</span><button aria-label="Shape color" title="Shape color" data-selection="color"><span class="atlasweave-color-dot"></span></button><i></i>${button("duplicate", "Duplicate shapes (⌘D)", 'data-selection="duplicate"')}${button("trash", "Delete shapes", 'data-selection="delete"')}`
              : "",
    );
    if (n && !n.card) {
      const type = context.querySelector('[data-pick="shape"]');
      if (["frame", "line"].includes(n.shape)) type.remove();
      if (n.shape === "line")
        context.querySelector("[data-selection=text]").hidden = true;
      if (n.shape === "text")
        context.querySelector("[data-selection=color]").hidden = true;
      if (!["rect", "round", "diamond"].includes(n.shape))
        context.querySelector('[data-pick="sizing"]').remove();
      if (separateThoughts(n).length)
        appendMarkup(
          context,
          button(
            "split",
            "Split into one card per thought",
            'data-selection="split"',
          ),
        );
    }
    if (n && board.model.edges.filter((e) => e.from === n.id).length > 1)
      appendMarkup(
        context,
        button("tidy", "Tidy branch (Shift+T)", 'data-selection="tidy"'),
      );
    if (board.selection.size > 1) {
      addTextSize();
      const text = chosen().some(hasText)
        ? button("align-left", "Text alignment", 'data-selection="text-align"')
        : "";
      appendMarkup(
        context,
        text +
          button(
            "arrange-left",
            "Arrange selection",
            'data-selection="arrange"',
          ),
      );
      for (const b of context.querySelectorAll(
        "[data-selection=text-align],[data-selection=arrange]",
      )) {
        b.setAttribute("aria-haspopup", "menu");
        b.setAttribute("aria-expanded", "false");
      }
    }
    if (n && !n.card && n.shape !== "frame" && clipboardCard(n.label, "", doc))
      appendMarkup(
        context,
        button(
          "table",
          "Convert to content card",
          'data-selection="convert-card"',
        ),
      );
    if (n?.card?.type === "table")
      context.querySelector(".atlasweave-color-dot").style.background = n.fill;
    if (n && !n.card) {
      const dot = context.querySelector(".atlasweave-color-dot");
      dot.classList.remove("atlasweave-connector-color");
      dot.style.background = n.fill;
    }
    if (board.selectedEdge !== null && board.model?.edges[board.selectedEdge]) {
      const e = board.model.edges[board.selectedEdge];
      const dot = context.querySelector(".atlasweave-color-dot");
      dot.style.removeProperty("background");
      applyConnectorColor(dot, e.color);
      context.querySelector(".atlasweave-edge-font").value = String(
        e.labelFontSize || 13,
      );
    }
    for (const b of context.querySelectorAll("[data-pick]")) showPicked(b);
    placeControls();
    highlight();
  }
  for (const side of ["top", "right", "bottom", "left"]) {
    const b = doc.createElement("button");
    b.className = "atlasweave-port";
    b.dataset.port = side;
    b.title = "Drag to connect";
    b.setAttribute("aria-label", `Drag ${side} connection handle`);

    handles.append(b);
    const q = doc.createElement("button");
    q.className = "atlasweave-quick-add";
    q.dataset.quickAdd = side;
    q.setAttribute("aria-label", `Add idea ${side}`);
    q.title = "Add connected idea";
    q.textContent = "+";
    handles.append(q);
  }
  for (const corner of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
    const b = doc.createElement("button");
    b.className = "atlasweave-resize";
    b.dataset.resize = corner;
    b.setAttribute("aria-label", `Resize ${corner} corner`);
    b.dataset.edgeGrip = String(corner.length === 1);

    $(".atlasweave-resizers").append(b);
  }

  function selectNode(id, additive = false, preserve = false) {
    if (!id) return;
    if (additive) {
      if (board.selection.has(id)) board.selection.delete(id);
      else board.selection.add(id);
    } else if (!preserve || !board.selection.has(id))
      board.selection = new Set([id]);
    syncSelection();
    board.selectedEdge = null;
    hideMenus();
    selectionControls();
  }
  function selectEdge(index) {
    board.selection.clear();
    board.selected = null;
    board.selectedEdge = index;
    hideMenus();
    selectionControls();
  }

  function drawEdgeControls() {
    const holder = $(".atlasweave-edge-controls");
    holder.hidden =
      board.selectedEdge === null ||
      !board.layout ||
      !!board.editing ||
      !!board.drag?.moved;
    if (holder.hidden) return;
    const link = board.layout.links[board.selectedEdge],
      points = link?.geometry?.points;
    if (!points?.length) {
      holder.hidden = true;
      return;
    }
    holder.replaceChildren();
    const labelBox = link.labelBox?.getBoundingClientRect();
    const origin = canvas.getBoundingClientRect();
    // A handle over the label would swallow the double-click that edits it.
    const coversLabel = (at) =>
      labelBox &&
      at.x + origin.left > labelBox.left - 8 &&
      at.x + origin.left < labelBox.right + 8 &&
      at.y + origin.top > labelBox.top - 8 &&
      at.y + origin.top < labelBox.bottom + 8;
    /** Slide a segment's handle along the segment until it clears the label. */
    function besideLabel(a, b) {
      const p = toLocal(a),
        q = toLocal(b);
      const points = [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9].map((t) => ({
        x: p.x + (q.x - p.x) * t,
        y: p.y + (q.y - p.y) * t,
      }));
      return points.find((at) => !coversLabel(at));
    }
    function handle(kind, index, p, label, at = toLocal(p)) {
      if (!at || (kind === "bend" && coversLabel(at))) return;
      const b = doc.createElement("button");
      b.className = `atlasweave-edge-control atlasweave-edge-${kind}`;
      b.dataset.edgeControl = kind;
      b.dataset.index = String(index);
      b.setAttribute("aria-label", label);
      b.title = label;
      b.style.left = `${at.x}px`;
      b.style.top = `${at.y}px`;
      holder.append(b);
    }
    handle("from", 0, points[0], "Reconnect source endpoint");
    handle("to", points.length - 1, points.at(-1), "Reconnect target endpoint");
    for (let i = 1; i < points.length - 1; i++)
      handle("bend", i, points[i], `Drag connector bend ${i}`);
    for (let i = 0; i < points.length - 1; i++) {
      if (points.length > 2 && (i === 0 || i === points.length - 2)) continue;
      const a = points[i],
        b = points[i + 1];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 14)
        handle(
          "segment",
          i,
          { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          `Drag connector segment ${i + 1}`,
          besideLabel(a, b) || null,
        );
    }
    if (link.labelBox) {
      const b = link.labelBox.getBoundingClientRect(),
        r = canvas.getBoundingClientRect(),
        h = doc.createElement("button");
      h.className = "atlasweave-edge-control atlasweave-edge-width-handle";
      h.dataset.edgeControl = "label-width";
      h.setAttribute("aria-label", "Resize connection label");
      h.title = "Drag to resize label width";
      h.style.left = `${b.right - r.left + 6}px`;
      h.style.top = `${b.top + b.height / 2 - r.top}px`;
      holder.append(h);
    }
  }

  /** Only the route handle nearest the pointer is shown. */
  function revealEdgeHandle(e) {
    const holder = $(".atlasweave-edge-controls");
    if (holder.hidden) return;
    let nearest = null,
      distance = 40;
    for (const b of holder.querySelectorAll(
      ".atlasweave-edge-bend,.atlasweave-edge-segment",
    )) {
      b.classList.remove("atlasweave-near");
      const r = b.getBoundingClientRect();
      const gap = Math.hypot(
        r.left + r.width / 2 - e.clientX,
        r.top + r.height / 2 - e.clientY,
      );
      if (gap < distance) {
        nearest = b;
        distance = gap;
      }
    }
    nearest?.classList.add("atlasweave-near");
  }
  const newIdea = (m) => ({
    id: nextId(m),
    label: "A new thought",
    shape: "rect",
    ...getDefaultBoxColor(),
    size: { width: 160, height: 80 },
  });
  const slotPreview = () => {
    const m = snapshotModel();
    return previewInsertion(m, board.selectedEdge, newIdea(m));
  };
  function tidy() {
    const id = board.selected;
    if (id) change((m) => tidyBranch(m, id));
  }
  function bindSelectionActions() {
    on(menu, "keydown", (e) => menuKeys(menu, e, closeMenu));
    on(context, "pointerover", (e) => {
      const action = e.target.closest("[data-selection]")?.dataset.selection;
      if (action === "duplicate") showGhost(planDuplicate());
      else if (action === "insert") showGhost(slotPreview());
    });
    on(context, "pointerout", (e) => {
      if (e.target.closest("[data-selection]") && !board.drag) showGhost(null);
    });
    on(context, "click", (e) => {
      const pick = e.target.closest("[data-pick]");
      if (pick) return openPicker(pick);
      const action = e.target.closest("[data-selection]")?.dataset.selection;

      if (action === "text") startText(board.selected);
      if (action === "convert-card")
        change((next) => {
          const node = next.nodes.find((item) => item.id === board.selected);
          const card = clipboardCard(node.label, "", doc);
          if (!validCard(card))
            throw new Error("Card exceeds the supported size.");
          Object.assign(node, cardNode(card));
        });
      if (action === "reverse-edge" && board.selectedEdge !== null)
        change((m) => reverseConnector(m.edges[board.selectedEdge]));
      if (action === "edge-text") startText(null, board.selectedEdge);
      if (action) showGhost(null);
      if (action === "duplicate") duplicate();
      if (action === "delete") removeSelection();
      if (action === "insert") {
        const index = board.selectedEdge;
        const id = nextId(board.model);
        change(
          (m) => {
            insertOnConnection(m, index, newIdea(m));
            board.selection = new Set([id]);
            board.selected = id;
            board.selectedEdge = null;
          },
          { editAfter: id, fresh: true },
        );
      }
      if (action === "split") {
        const id = board.selected;
        change((m) => {
          board.selection = new Set(
            splitThoughts(m, id, nextId, (node) =>
              board.layout.fitText(id, node),
            ),
          );
        });
      }
      if (action === "tidy") tidy();
      if (action === "arrange")
        openMenu(e.target.closest("button"), "Arrange selection", [
          ...ARRANGEMENTS.map(([mode, label, name]) => ({
            label,
            name,
            run: () =>
              change((m) => arrangeNodes(m, [...board.selection], mode)),
          })),
          ...[false, true].map((height) => ({
            label: height ? "Same size" : "Same width",
            name: height ? "same-size" : "same-width",
            run: () =>
              change((m) =>
                matchSizes(
                  m,
                  board.selection,
                  (node, width) =>
                    board.layout.neededHeight({ ...node, width, height: 80 }),
                  { height },
                ),
              ),
          })),
        ]);
      if (action === "text-align") {
        const nodes = chosen().filter(hasText);
        openMenu(
          e.target.closest("button"),
          "Text alignment",
          ["left", "center", "right", "justify"].map((align) => ({
            label: `Align text ${align}`,
            name: `align-${align}`,
            run: () => {
              const ids = new Set(nodes.map((n) => n.id));
              change((m) => {
                for (const node of m.nodes)
                  if (ids.has(node.id)) {
                    node.textAlign = align;
                    delete node.textAlignments;
                  }
              });
            },
          })),
        );
      }
      if (action === "reset-route")
        change((m) => {
          const edge = m.edges[board.selectedEdge];
          delete edge.waypoints;
          delete edge.labelOffset;
          delete edge.labelAt;
          delete edge.fromSide;
          delete edge.toSide;
          delete edge.fromRatio;
          delete edge.toRatio;
          edge.routing = "auto";
        });
      if (action === "color") {
        // One menu at a time: the palette opens where the others do.
        closeMenu(false);
        if (palette.hidden) showPalette();
        else palette.hidden = true;
        placeControls();
      }
    });
    on(context, "change", (e) => {
      if (e.target.matches(".atlasweave-edge-font"))
        change(
          (m) =>
            (m.edges[board.selectedEdge].labelFontSize = Number(
              e.target.value,
            )),
        );
    });
    function showPalette() {
      palette.replaceChildren();
      const isEdge = board.selectedEdge !== null,
        choices = isEdge
          ? Object.keys(CONNECTOR_COLORS).map((color) => [color, color])
          : SHAPE_COLORS;
      for (const [fill, stroke] of choices) {
        const b = doc.createElement("button");
        if (isEdge) applyConnectorColor(b, fill);
        else {
          b.style.background = fill;
          b.style.borderColor = stroke;
        }
        b.setAttribute(
          "aria-label",
          `${isEdge ? "Connection color" : "Color"} ${fill}`,
        );
        b.title = fill;
        palette.append(b);
        on(b, "click", () => {
          change((m) => {
            if (isEdge) m.edges[board.selectedEdge].color = fill;
            else
              for (const n of m.nodes)
                if (board.selection.has(n.id))
                  Object.assign(n, { fill, stroke });
          });
          palette.hidden = true;
        });
      }
      palette.hidden = false;
    }
  }
  return {
    syncSelection,
    highlight,
    placePorts,
    placeControls,
    toolbarObstacles,
    toolbarBounds,
    selectionControls,
    selectNode,
    selectEdge,
    revealEdgeHandle,
    closeMenu,
    tidy,
    bindSelectionActions,
  };
}
