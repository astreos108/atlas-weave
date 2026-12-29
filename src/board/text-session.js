import { createTextEditor } from "../text-editor.js";
import { FRAME_TITLE_SPACE } from "../domain/board-actions.js";
export function createTextSession({
  board,
  doc,
  win,
  root,
  canvas,
  diagram,
  signal,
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
  toolbarObstacles,
  toolbarBounds,
  onClickAway,
  getSource,
  undo,
}) {
  /**
   * `fresh`: this object was just made, so its first text joins that change.
   * `caret`: a client point to put the caret at, instead of selecting all.
   */
  function startText(
    id = null,
    edgeIndex = null,
    { fresh = false, caret = null } = {},
  ) {
    finishText();
    hideMenus();
    let n = id && board.layout?.nodes.get(id),
      edge = edgeIndex !== null && board.model?.edges[edgeIndex];
    if (!n && !edge) return;
    if (n?.card) return cardEditor.editCard(n);
    if (n) {
      board.selection = new Set([id]);
      board.selected = id;
      board.selectedEdge = null;
    } else {
      board.selection.clear();
      board.selected = null;
      board.selectedEdge = edgeIndex;
    }
    const foreign = doc.createElementNS(
      "http://www.w3.org/2000/svg",
      "foreignObject",
    );
    foreign.classList.add("atlasweave-live-foreign");
    const host = doc.createElement("div");
    host.className = "atlasweave-live-host";
    if (n?.shape === "frame") host.classList.add("atlasweave-live-frame-title");
    if (n?.shape === "text") host.classList.add("atlasweave-live-annotation");
    foreign.append(host);
    const worldWidth = n
      ? n.shape === "frame"
        ? Math.min(n.width - 8, Math.max(160, n.label.length * 10))
        : n.width -
          (n.shape === "text" ? 0 : n.shape === "diamond" ? n.width * 0.55 : 32)
      : edge.labelWidth || 180;
    const worldHeight = n
      ? n.shape === "frame"
        ? FRAME_TITLE_SPACE - 4
        : n.height - (n.shape === "text" ? 0 : 28)
      : Math.max(60, (edge.labelFontSize || 13) * 4);
    foreign.setAttribute(
      "x",
      n
        ? -n.width / 2 +
            (n.shape === "frame"
              ? 4
              : n.shape === "diamond"
                ? n.width * 0.275
                : n.shape === "text"
                  ? 0
                  : 16)
        : board.layout.links[edgeIndex].geometry.label.x - worldWidth / 2,
    );
    foreign.setAttribute(
      "y",
      n
        ? n.shape === "frame"
          ? -n.height / 2 - FRAME_TITLE_SPACE + 4
          : -n.height / 2 + (n.shape === "text" ? 0 : 14)
        : board.layout.links[edgeIndex].geometry.label.y - worldHeight / 2,
    );
    foreign.setAttribute("width", worldWidth);
    foreign.setAttribute("height", worldHeight);
    (n ? n.el : diagram.querySelector("svg")).append(foreign);
    if (!n) {
      board.layout.links[edgeIndex].label?.setAttribute("visibility", "hidden");
      board.layout.links[edgeIndex].mathEl?.setAttribute(
        "visibility",
        "hidden",
      );
    }
    const originalFontSize = n ? n.textSize || 16 : edge.labelFontSize || 13;
    let fontSize = originalFontSize;
    const originalSize = n
      ? { width: n.width, height: n.height, x: n.x, y: n.y }
      : null;
    let explicitResize = false;
    const freshSource = fresh ? getSource() : null;
    const resizeEditor = (size) => {
      board.layout.resize(n.id, size);
      board.layout.move(n.id, {
        x:
          n.shape === "text"
            ? originalSize.x + (n.width - originalSize.width) / 2
            : n.x,
        y: originalSize.y + (n.height - originalSize.height) / 2,
      });
      board.layout.redraw();
      const inset =
        n.shape === "text" ? 0 : n.shape === "diamond" ? n.width * 0.55 : 32;
      foreign.setAttribute("x", -n.width / 2 + inset / 2);
      foreign.setAttribute("y", -n.height / 2 + (n.shape === "text" ? 0 : 14));
      foreign.setAttribute("width", n.width - inset);
      foreign.setAttribute("height", n.height - (n.shape === "text" ? 0 : 28));
      positionEditor();
    };
    const editor = createTextEditor({
      countable: n?.shape !== "frame",
      doc,
      root,
      signal: signal,
      value: n ? n.label : edge.label,
      toolbarObstacles,
      toolbarBounds,
      label: n ? "Shape text" : "Connection text",
      fontSize,
      surfaceHost: host,
      ownsPress: (e) => {
        if (foreign.contains(e.target)) return true;
        if (!n) return false;
        if (n.shape === "frame") return e.target === n.titleHit;
        const other = e.target.closest(".node");
        if (other && other !== n.el) return false;
        if (!other && !canvas.contains(e.target)) return false;
        // Geometry, not drawn pixels: a decision's corners belong to it too.
        const box = toLocal(n),
          r = canvas.getBoundingClientRect(),
          slop = 4;
        return (
          Math.abs(e.clientX - r.left - box.x) <=
            (n.width * board.zoom) / 2 + slop &&
          Math.abs(e.clientY - r.top - box.y) <=
            (n.height * board.zoom) / 2 + slop
        );
      },
      resolveTitle: resolveBoardLinkTitle,
      suggestLinks: suggestBoardLinks,
      onOpenLink: (link, internal) =>
        internal
          ? openBoardLink(link)
          : win.open(link, "_blank", "noopener,noreferrer"),
      onExpand: () => {
        if (!n || n.card || n.shape === "frame") return;
        explicitResize = true;
        resizeEditor(board.layout.fitText(n.id));
      },
      onDraft: (value, surface, size) => {
        fontSize = size;
        if (!n) {
          const height = Math.max(worldHeight, Math.ceil(size * 1.4) * 2);
          foreign.setAttribute("height", height);
          foreign.setAttribute(
            "y",
            board.layout.links[edgeIndex].geometry.label.y - height / 2,
          );
          return;
        }
        n.textSize = size;
        n.label = value;
        if (n.shape === "text") {
          resizeEditor({ width: n.width, height: n.height });
          return;
        }
        const limit = Math.max(
          originalSize.height,
          (canvas.clientHeight - 130) / board.zoom,
        );
        const height = Math.min(limit, surface.scrollHeight + 28);
        if (n.shape !== "frame" && !n.sizing && height > n.height + 2) {
          resizeEditor({ width: n.width, height });
        } else {
          board.layout.resize(n.id, { width: n.width, height: n.height });
          if (n.sizing === "fit") editor.setDisplaySize(n.fontSize);
        }
      },
      verticalAlign:
        n && !["frame", "text"].includes(n.shape)
          ? n.verticalAlign || "middle"
          : undefined,
      alignment:
        n?.textAlign ||
        (["text", "frame"].includes(n?.shape) ? "left" : "center"),
      alignments: n?.textAlignments || [],
      outlineStyle: n?.outlineStyle,
      getPreferences: () =>
        n?.shape === "frame"
          ? { ...preferences.textPreferences, counterEnabled: false }
          : preferences.textPreferences,
      onCommit: (away = false) => {
        finishText();
        canvas.focus({ preventScroll: true });
        if (away === true) onClickAway();
      },
      // Undo before typing anything takes back the object that was just made.
      onUndoPast: fresh
        ? () => {
            // Someone else's edit may have come in since; that one stays.
            const newest = freshSource === getSource();
            finishText(true);
            canvas.focus({ preventScroll: true });
            if (newest) undo();
          }
        : null,
      onCancel: () => {
        finishText(true);
        canvas.focus({ preventScroll: true });
      },
    });
    const { input, wrapper } = editor;
    /** Keep the formatting tools with the text while the view moves. */
    const positionEditor = () => {
      const zoom = board.zoom;
      let center, size;
      if (n?.shape === "frame") {
        size = { width: worldWidth, height: worldHeight };
        center = {
          x: n.x - n.width / 2 + 4 + worldWidth / 2,
          y: n.y - n.height / 2 - FRAME_TITLE_SPACE + 4 + worldHeight / 2,
        };
      } else if (n) {
        size = { width: n.width, height: n.height };
        center = n;
      } else {
        const label = board.layout.links[edgeIndex]?.geometry?.label;
        size = {
          width: edge.labelWidth || 180,
          height: Math.max(60, (edge.labelFontSize || 13) * 4),
        };
        center = label;
      }
      const at = toLocal(center);
      const height = Math.min(
        canvas.clientHeight - 130,
        Math.max(24, size.height * zoom),
      );
      wrapper.style.width = `${size.width * zoom}px`;
      wrapper.style.height = `${height}px`;
      wrapper.style.left = `${at.x}px`;
      wrapper.style.top = `${Math.max(80 + height / 2, Math.min(canvas.clientHeight - 40 - height / 2, at.y))}px`;
    };
    positionEditor();
    if (n) input.classList.add("atlasweave-node-editor");
    else input.classList.add("atlasweave-connector-editor");
    board.editing = {
      input,
      editor,
      id,
      edgeIndex,
      foreign,
      freshSource,
      position() {
        positionEditor();
        editor.placeTools();
      },
      /** The board was drawn again around this editor. */
      reattach() {
        if (n) {
          const { width, height } = n;
          n = board.layout.nodes.get(id);
          n.el.classList.add("atlasweave-editing");
          n.label = input.value;
          n.textSize = fontSize;
          if (n.shape !== "frame" && (n.width !== width || n.height !== height))
            resizeEditor({ width, height });
        } else {
          edgeIndex = board.editing.edgeIndex;
          edge = board.model.edges[edgeIndex];
          const link = board.layout.links[edgeIndex],
            label = link.geometry.label;
          foreign.setAttribute("x", label.x - worldWidth / 2);
          link.label?.setAttribute("visibility", "hidden");
          link.mathEl?.setAttribute("visibility", "hidden");
        }
        editor.update();
      },
      originalSize,
      didExplicitResize: () => explicitResize,
      getFontSize: () => fontSize,
      originalFontSize,
      original: input.value,
      originalVertical: editor.getVerticalAlign(),
      originalOutlineStyle: n?.outlineStyle,
      originalAlignments: JSON.stringify(n?.textAlignments || []),
    };
    if (n) n.el.classList.add("atlasweave-editing");
    selectionControls();
    input.focus();
    input.select();
    editor.update();
    // Rich normalization may replace DOM children. Restore focus and selection
    // after the first projection so the first keystroke belongs to this editor.
    input.focus();
    if (caret) editor.placeCaret(caret.x, caret.y);
    else input.select();
  }
  function getEditorSession() {
    return board.editing
      ? {
          id: board.editing.id,
          edgeIndex: board.editing.edgeIndex,
          value: board.editing.input.value,
          start: board.editing.input.selectionStart,
          end: board.editing.input.selectionEnd,
          alignments: board.editing.editor.getAlignments(),
          outlineStyle: board.editing.editor.getOutlineStyle(),
          fontSize: board.editing.getFontSize(),
          viewport: { zoom: board.zoom, pan: { ...board.pan } },
        }
      : { viewport: { zoom: board.zoom, pan: { ...board.pan } } };
  }
  function restoreEditorSession(session) {
    if (!session) return;
    if (
      Number.isFinite(session.viewport?.zoom) &&
      Number.isFinite(session.viewport?.pan?.x) &&
      Number.isFinite(session.viewport?.pan?.y)
    ) {
      board.zoom = Math.max(0.05, Math.min(3, session.viewport.zoom));
      board.pan = { ...session.viewport.pan };
      view();
    }
    if (!session.id && session.edgeIndex == null) return;
    startText(session.id, session.edgeIndex);
    if (board.editing) {
      board.editing.input.value = session.value;
      board.editing.editor.setOutlineStyle(session.outlineStyle);
      if (session.fontSize) board.editing.editor.setFontSize(session.fontSize);
      board.editing.input.setSelectionRange(session.start, session.end);
      board.editing.editor.update();
    }
  }
  function finishText(cancel = false) {
    if (!board.editing) return;
    const current = board.editing,
      alignments = current.editor.getAlignments();
    const commit =
      !cancel &&
      (current.input.value !== current.original ||
        JSON.stringify(alignments) !== current.originalAlignments ||
        current.editor.getVerticalAlign() !== current.originalVertical ||
        current.editor.getOutlineStyle() !== current.originalOutlineStyle ||
        current.getFontSize() !== current.originalFontSize ||
        current.didExplicitResize());
    board.editing = null;
    current.editor.remove();
    current.foreign.remove();
    if (current.id) {
      const n = board.layout.nodes.get(current.id),
        saved = board.model.nodes.find((n) => n.id === current.id);
      if (n && saved) {
        n.label =
          commit && n.shape === "text" ? current.input.value : saved.label;
        n.textSize =
          commit && n.shape === "text" ? current.getFontSize() : saved.textSize;
        board.layout.resize(
          n.id,
          commit ? { width: n.width, height: n.height } : current.originalSize,
        );
        if (
          !commit &&
          (n.y !== current.originalSize.y || n.x !== current.originalSize.x)
        ) {
          board.layout.move(n.id, {
            x: current.originalSize.x,
            y: current.originalSize.y,
          });
          board.layout.redraw();
        }
      }
    } else {
      board.layout.links[current.edgeIndex]?.label?.removeAttribute(
        "visibility",
      );
      board.layout.links[current.edgeIndex]?.mathEl?.removeAttribute(
        "visibility",
      );
    }
    diagram
      .querySelectorAll(".atlasweave-editing")
      .forEach((el) => el.classList.remove("atlasweave-editing"));
    if (commit) {
      const value = current.input.value;
      change(
        (m) => {
          if (current.id) {
            const n = m.nodes.find((n) => n.id === current.id);
            if (n) {
              n.label = value || "Untitled";
              n.textAlignments = alignments;
              if (current.editor.getVerticalAlign())
                n.verticalAlign = current.editor.getVerticalAlign();
              const outlineStyle = current.editor.getOutlineStyle();
              if (outlineStyle) n.outlineStyle = outlineStyle;
              else delete n.outlineStyle;
              if (current.getFontSize() !== current.originalFontSize)
                n.textSize = current.getFontSize();
            }
          } else if (m.edges[current.edgeIndex]) {
            m.edges[current.edgeIndex].label = value;
            if (current.getFontSize() !== current.originalFontSize)
              m.edges[current.edgeIndex].labelFontSize = current.getFontSize();
          }
        },
        {
          amend:
            current.freshSource !== null && current.freshSource === getSource(),
        },
      );
    }
    placeControls();
  }
  function fitText(id) {
    finishText();
    const n = board.layout?.nodes.get(id);
    if (!n || n.card || n.shape === "frame") return;
    const size = board.layout.fitText(id);
    change((m) => {
      const node = m.nodes.find((n) => n.id === id);
      node.size = size;
      if (node.shape === "text") node.textWrap = false;
    });
  }

  return {
    startText,
    finishText,
    getEditorSession,
    restoreEditorSession,
    fitText,
    reattachText: () => board.editing?.reattach(),
    positionEditor: () => board.editing?.position(),
  };
}
