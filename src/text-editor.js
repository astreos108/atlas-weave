import { icon } from "./icons.js";
import { createSizeScrubber } from "./size-scrubber.js";
import { menuItem, menuKeys } from "./board/popup-menu.js";
import { placeToolbar } from "./board/toolbar-placement.js";
import { textSize } from "./model.js";
import { setMarkup } from "./markup.js";
import { inlineLinkPicker } from "./inline-link-picker.js";
import { createRichSurface } from "./rich-text-surface.js";
import {
  ALIGNMENTS,
  characterCount,
  wrapSelection,
  paragraphRange,
  listLines,
  listStyleAt,
  outlineStyles,
  indentList,
  continueList,
} from "./text-format.js";
let editorSequence = 0;
/** An editor session owns its transient draft and selection; blur never commits. */
export function createTextEditor({
  countable = true,
  onUndoPast = null,
  doc,
  root,
  signal,
  value,
  alignments = [],
  alignment = "center",
  verticalAlign,
  outlineStyle,
  fontSize = 16,
  getPreferences,
  onCommit,
  onCancel,
  onDraft,
  label = "Shape text",
  surfaceHost,
  resolveTitle,
  onExpand,
  onOpenLink,
  suggestLinks,
  ownsPress = () => false,
  toolbarObstacles = () => [],
  toolbarBounds = () => ({
    x: 10,
    y: 10,
    width: root.clientWidth - 20,
    height: root.clientHeight - 20,
  }),
}) {
  const localAbort = new doc.defaultView.AbortController();
  const abortEditor = () => localAbort.abort();
  signal.addEventListener("abort", abortEditor, { once: true });
  const wrapper = doc.createElement("div");
  wrapper.className = "atlasweave-text-edit";
  let lineAlignments = [...alignments];
  const surface = createRichSurface(doc, {
    value,
    resolveTitle,
    onExpand,
    onOpenLink,
    alignment,
    getAlignments: () => lineAlignments,
    getOutlineStyle: () => outlineStyle,
    getVerticalAlign: () => verticalAlign,
    setOutlineStyle: (style) => (outlineStyle = style),
  });
  const input = surface.input;
  input.id = `atlasweave-text-editor-${++editorSequence}`;
  const inputLabel = doc.createElement("span");
  inputLabel.id = input.id + "-label";
  inputLabel.className = "atlasweave-sr-only";
  inputLabel.textContent = label;
  input.setAttribute("aria-labelledby", inputLabel.id);
  const tools = doc.createElement("div");
  tools.className = "atlasweave-text-tools atlasweave-popover";
  tools.setAttribute("role", "toolbar");
  tools.setAttribute("aria-label", "Text formatting");
  const footer = doc.createElement("div");
  footer.className = "atlasweave-text-footer";
  const counter = doc.createElement("span");
  counter.className = "atlasweave-character-count";
  counter.setAttribute("aria-live", "polite");
  const overflow = doc.createElement("button");
  overflow.type = "button";
  overflow.className = "atlasweave-text-overflow";
  overflow.textContent = "›";
  overflow.setAttribute("aria-label", "Expand text editor");
  footer.append(counter, overflow);
  wrapper.append(inputLabel, tools, footer);
  (surfaceHost || wrapper).append(input);
  root.append(wrapper);
  let selected = { start: 0, end: value.length },
    expanded = false;
  let previousValue = value,
    history = [
      {
        value,
        alignments: [...alignments],
        start: 0,
        end: value.length,
        size: textSize(fontSize),
      },
    ],
    historyIndex = 0,
    restoring = false,
    scrubbing = false,
    currentSize = textSize(fontSize);
  const on = (el, name, fn, options = {}) =>
    el.addEventListener(name, fn, { ...options, signal: localAbort.signal });
  const remember = () => {
    selected = { start: input.selectionStart, end: input.selectionEnd };
    syncAlignment();
  };
  let settled = null;
  /** Tools stay inside the board, clear of this text and the cards around it. */
  const placeTools = () => {
    const box = wrapper.getBoundingClientRect(),
      host = root.getBoundingClientRect(),
      size = { width: tools.offsetWidth, height: tools.offsetHeight },
      own = {
        x: box.left - host.left,
        y: box.top - host.top,
        width: box.width,
        height: box.height,
      },
      x = own.x + (own.width - size.width) / 2;
    const at = placeToolbar({
      size,
      wanted: [
        { x, y: own.y - size.height - 6 },
        { x, y: own.y + own.height + 6 },
      ],
      obstacles: [...toolbarObstacles(), own],
      bounds: toolbarBounds(),
      previous: settled && { x: x + settled.dx, y: own.y + settled.dy },
    });
    settled = { dx: at.x - x, dy: at.y - own.y };
    tools.style.left = `${at.x - own.x + size.width / 2}px`;
    tools.style.top = `${at.y - own.y}px`;
    // The counter sits under the text, or under the tools when they are there.
    const under = at.y - own.y - own.height;
    footer.style.top =
      under >= 0 && under < 30
        ? `${own.height + under + size.height + 6}px`
        : "calc(100% + 6px)";
  };
  const update = () => {
    if (previousValue !== input.value) {
      let prefix = 0,
        suffix = 0;
      while (
        prefix < previousValue.length &&
        prefix < input.value.length &&
        previousValue[prefix] === input.value[prefix]
      )
        prefix++;
      while (
        suffix < previousValue.length - prefix &&
        suffix < input.value.length - prefix &&
        previousValue[previousValue.length - 1 - suffix] ===
          input.value[input.value.length - 1 - suffix]
      )
        suffix++;
      const line = previousValue.slice(0, prefix).split("\n").length - 1;
      const removed =
        previousValue.slice(prefix, previousValue.length - suffix).split("\n")
          .length - 1;
      const added =
        input.value.slice(prefix, input.value.length - suffix).split("\n")
          .length - 1;
      if (removed || added)
        lineAlignments.splice(
          line + 1,
          removed,
          ...Array(added).fill(lineAlignments[line] || alignment),
        );
      previousValue = input.value;
    }
    onDraft?.(input.value, input, currentSize);
    const prefs = getPreferences(),
      count = characterCount(input.innerText.replaceAll("\u200b", ""));
    counter.hidden = !countable || !prefs.counterEnabled;
    counter.textContent = `${count} / ${prefs.characterTarget}`;
    counter.classList.toggle(
      "atlasweave-over-target",
      count > prefs.characterTarget,
    );
    counter.setAttribute(
      "aria-label",
      `${count} characters, target ${prefs.characterTarget}. ${Math.max(0, prefs.characterTarget - count)} remaining.`,
    );
    overflow.hidden = !expanded && input.scrollHeight <= input.clientHeight + 2;
    overflow.textContent = expanded ? "‹" : "›";
    overflow.setAttribute("aria-expanded", String(expanded));
    overflow.setAttribute(
      "aria-label",
      expanded ? "Collapse text editor" : "Expand text editor",
    );
    placeTools();
    if (!restoring) {
      const last = history[historyIndex];
      if (
        last.value !== input.value ||
        (last.size !== currentSize && !scrubbing) ||
        JSON.stringify(last.alignments) !== JSON.stringify(lineAlignments)
      ) {
        history = history.slice(0, historyIndex + 1);
        history.push({
          value: input.value,
          alignments: [...lineAlignments],
          start: input.selectionStart,
          end: input.selectionEnd,
          size: currentSize,
        });
        historyIndex++;
        if (history.length > 100) {
          history.shift();
          historyIndex--;
        }
      }
    }
    syncAlignment();
  };
  const replace = (result) => {
    input.value = result.value;
    input.focus();
    input.setSelectionRange(result.start, result.end);
    remember();
    update();
  };
  const wrap = (left, right = left) => {
    const { start, end } = selected,
      s = input.value;
    const mark = {
      "**": ["strong", "strong,b"],
      "*": ["em", "em,i"],
      "==": ["mark", "mark"],
    }[left];
    if (start === end && mark) {
      input.pendingMark(...mark);
      input.focus();
      remember();
      update();
      return;
    }

    if (
      input.activeMark(
        { "**": "strong,b", "*": "em,i", "==": "mark" }[left] ||
          "nonexistent-mark",
      ) &&
      s.slice(start - left.length, start) === left &&
      s.slice(end, end + right.length) === right
    )
      replace({
        value:
          s.slice(0, start - left.length) +
          s.slice(start, end) +
          s.slice(end + right.length),
        start: start - left.length,
        end: end - left.length,
      });
    else replace(wrapSelection(s, start, end, left, right));
  };
  const action = (label, text, fn, shortcut = "") => {
    const b = doc.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.title = shortcut ? `${label} (${shortcut})` : label;
    b.textContent = text;
    on(b, "pointerdown", (e) => {
      e.preventDefault();
      remember();
    });
    on(b, "click", (e) => {
      e.stopPropagation();
      fn();
    });
    tools.append(b);
    return b;
  };
  const divide = () => tools.append(doc.createElement("i"));
  for (const [label, name, mark, shortcut] of [
    ["Bold", "bold", "**", "⌘B"],
    ["Italic", "italic", "*", "⌘I"],
    ["Highlight", "highlighter", "==", "⌘⇧H"],
  ])
    setMarkup(
      action(label, "", () => wrap(mark), shortcut),
      icon(name),
    );
  divide();
  // One list picker: each choice shows what the list will look like.
  const listChoices = [
    { id: "bullet", label: "Bullets", rows: ["•", "•", "•"] },
    { id: "number", label: "Numbers", rows: ["1.", "2.", "3."] },
    { id: "traditional", rows: ["I.", " A.", " B."] },
    { id: "mixed", rows: ["1.", " i.", " ii."] },
    { id: "decimal", rows: ["1.", " 1.1.", " 1.2."] },
  ].map((choice) => ({
    label: outlineStyles.find((style) => style.id === choice.id)?.label,
    ...choice,
  }));
  const listMenu = doc.createElement("div");
  listMenu.className = "atlasweave-list-menu atlasweave-popover";
  listMenu.setAttribute("role", "menu");
  listMenu.setAttribute("aria-label", "List style");
  listMenu.hidden = true;
  const applyList = (id) => {
    outlineStyle = ["bullet", "number"].includes(id) ? undefined : id;
    const value = listLines(
      input.value,
      selected.start,
      selected.end,
      id !== "bullet",
      outlineStyle,
    );
    const { last } = paragraphRange(input.value, selected.start, selected.end);
    const caret = value
      .split("\n")
      .slice(0, last + 1)
      .join("\n").length;
    replace({ value, start: caret, end: caret });
  };
  const closeList = (refocus = true) => {
    if (listMenu.hidden) return;
    listMenu.hidden = true;
    listButton.setAttribute("aria-expanded", "false");
    if (refocus) {
      input.focus();
      input.setSelectionRange(selected.start, selected.end);
    }
  };
  const listButton = action("List style", "", () => {
    if (!listMenu.hidden) return closeList();
    collapse();
    const current = listStyleAt(input.value, selected.start, outlineStyle);
    listMenu.replaceChildren(
      ...listChoices.map(({ id, label, rows }) => {
        const item = menuItem(doc, {
          role: "menuitemradio",
          label,
          checked: id === current,
          markup: `<span aria-hidden="true">${rows
            .map(
              (row) =>
                `<span class="atlasweave-list-row${row.startsWith(" ") ? " atlasweave-list-nested" : ""}"><b>${row.trim()}</b><i></i></span>`,
            )
            .join("")}</span>`,
        });
        item.addEventListener("pointerdown", (e) => e.preventDefault());
        item.addEventListener("click", (e) => {
          e.stopPropagation();
          closeList();
          applyList(id);
        });
        return item;
      }),
    );
    listMenu.hidden = false;
    listButton.setAttribute("aria-expanded", "true");
    const box = listButton.getBoundingClientRect(),
      host = wrapper.getBoundingClientRect();
    listMenu.style.left = `${box.left - host.left}px`;
    // Beyond the tools, away from the text being formatted.
    const above = tools.getBoundingClientRect().top < host.top;
    const room = root.getBoundingClientRect().top + 4;
    const top = box.top - listMenu.offsetHeight - 8;
    listMenu.style.top = `${(above && top > room ? top : box.bottom + 6) - host.top}px`;
    (
      listMenu.querySelector('[aria-checked="true"]') ||
      listMenu.firstElementChild
    ).focus();
  });
  listButton.setAttribute("aria-haspopup", "menu");
  listButton.setAttribute("aria-expanded", "false");
  setMarkup(listButton, icon("list"));
  on(listButton, "keydown", (e) => e.stopPropagation());
  on(listMenu, "keydown", (e) => menuKeys(listMenu, e, closeList));
  wrapper.append(listMenu);
  const picker = inlineLinkPicker({
    doc,
    input,
    wrapper,
    replace,
    on,
    suggest: suggestLinks,
    rawLink: surface.rawLink,
    signal: localAbort.signal,
  });
  let linkPanel = null;
  function editWebLink() {
    linkPanel?.remove();
    remember();
    picker.close();
    const link = input.linkAtSelection();
    const existing = link?.internal ? null : link,
      range = existing
        ? { start: existing.start, end: existing.end }
        : selected;
    const text =
      existing?.label || input.value.slice(range.start, range.end) || "Link";
    const panel = doc.createElement("div");
    panel.className = "atlasweave-live-link-panel atlasweave-popover";
    linkPanel = panel;
    const target = doc.createElement("input");
    target.setAttribute("aria-label", "Link target");
    target.placeholder = "https://example.com";
    target.value = existing?.target || "https://";
    const apply = doc.createElement("button");
    apply.textContent = "✓";
    apply.setAttribute("aria-label", "Apply link");
    const save = () => {
      const url = target.value.trim();
      const valid = /^(https?:\/\/[^\s)]+|mailto:[^\s)]+)$/.test(url);
      target.setAttribute("aria-invalid", String(!valid));
      if (!valid) return;
      const markup = `[${text}](${url})`;
      const old = input.value;
      panel.remove();
      linkPanel = null;
      replace({
        value: old.slice(0, range.start) + markup + old.slice(range.end),
        start: range.start,
        end: range.start + markup.length,
      });
    };
    on(panel, "pointerdown", (e) => e.stopPropagation());
    on(apply, "click", save);
    on(target, "keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        save();
      }
      if (e.key === "Escape") {
        panel.remove();
        linkPanel = null;
        input.focus();
      }
    });
    panel.append(target, apply);
    wrapper.append(panel);
    target.focus();
    target.select();
  }
  const setFontSize = (size) => {
    currentSize = textSize(size);
    scrubber.set(currentSize);
    input.style.fontSize = currentSize + "px";
    input.style.lineHeight = Math.ceil(currentSize * 1.4) + "px";
  };
  const scrubber = createSizeScrubber(doc, {
    label: "Text size",
    className: "atlasweave-text-size",
    on,
    value: fontSize,
    onStart: remember,
    onPreview(size) {
      scrubbing = true;
      currentSize = size;
      input.style.fontSize = size + "px";
      input.style.lineHeight = Math.ceil(size * 1.4) + "px";
      update();
    },
    onCommit(size) {
      scrubbing = false;
      setFontSize(size);
      input.focus();
      input.setSelectionRange(selected.start, selected.end);
      update();
    },
  });
  setFontSize(fontSize);
  divide();
  tools.append(scrubber.field);
  const alignmentButtons = new Map();
  const alignmentGroup = doc.createElement("div");
  alignmentGroup.className = "atlasweave-text-alignment";
  alignmentGroup.setAttribute("role", "group");
  alignmentGroup.setAttribute("aria-label", "Text alignment");
  const alignmentWell = () => {
    const well = doc.createElement("div");
    well.className = "atlasweave-well";
    alignmentGroup.append(well);
    return well;
  };
  const toggle = action("Paragraph alignment", "", () => {
    closeList(false);
    alignmentGroup.hidden = !alignmentGroup.hidden;
    toggle.setAttribute("aria-expanded", String(!alignmentGroup.hidden));
  });
  const collapse = () => {
    alignmentGroup.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  };
  collapse();
  const verticalButtons = new Map();
  function syncVertical() {
    if (!verticalAlign) return;
    surfaceHost.style.alignItems = {
      top: "flex-start",
      middle: "center",
      bottom: "flex-end",
    }[verticalAlign];
    for (const [choice, b] of verticalButtons)
      b.setAttribute("aria-pressed", String(choice === verticalAlign));
  }
  on(
    doc,
    "pointerdown",
    (event) => {
      if (wrapper.contains(event.target)) {
        if (
          !toggle.contains(event.target) &&
          !alignmentGroup.contains(event.target)
        )
          collapse();
        if (
          !listMenu.contains(event.target) &&
          !listButton.contains(event.target)
        )
          closeList(false);
        return;
      }
      if (input.contains(event.target)) {
        collapse();
        closeList(false);
        return;
      }
      if (event.button !== 0 || event.target.closest(".atlasweave-resizers"))
        return;
      if (ownsPress(event)) {
        // The card's padding belongs to its text: move the caret, stay here.
        event.preventDefault();
        event.stopPropagation();
        collapse();
        closeList(false);
        selectFrom(event);
        return;
      }
      onCommit(true);
    },
    { capture: true },
  );
  for (const type of ["mousedown", "click", "dblclick"])
    on(
      doc,
      type,
      (event) => {
        if (
          event.button !== 0 ||
          wrapper.contains(event.target) ||
          input.contains(event.target) ||
          event.target.closest(".atlasweave-resizers") ||
          !ownsPress(event)
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        if (type !== "dblclick") return;
        const selection = doc.getSelection();
        selection.modify("move", "backward", "word");
        selection.modify("extend", "forward", "word");
        remember();
      },
      { capture: true },
    );
  /** The text position closest to a client point, even outside the text. */
  function nearestCaret(x, y) {
    const all = doc.createRange();
    all.selectNodeContents(input);
    let best = null,
      distance = Infinity;
    for (const r of all.getClientRects()) {
      if (!r.height) continue;
      const dx = Math.max(r.left - x, 0, x - r.right),
        dy = Math.max(r.top - y, 0, y - r.bottom);
      // The closest line first, then the closest text on that line.
      const d = dy * 1000 + dx;
      if (d < distance) {
        best = r;
        distance = d;
      }
    }
    if (!best) return null;
    const range = doc.caretRangeFromPoint?.(
      Math.max(best.left + 0.5, Math.min(best.right - 0.5, x)),
      Math.max(best.top + 1, Math.min(best.bottom - 1, y)),
    );
    return range && input.contains(range.startContainer) ? range : null;
  }
  /** Press and drag from the padding selects text as if it began inside. */
  function selectFrom(event) {
    input.focus({ preventScroll: true });
    const selection = doc.getSelection();
    const place = (e, extend) => {
      const range = nearestCaret(e.clientX, e.clientY);
      if (!range) return;
      if (extend && selection.rangeCount)
        selection.extend(range.startContainer, range.startOffset);
      else {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      remember();
    };
    place(event, event.shiftKey);
    const gesture = new doc.defaultView.AbortController();
    const until = {
      capture: true,
      signal: doc.defaultView.AbortSignal.any([
        gesture.signal,
        localAbort.signal,
      ]),
    };
    doc.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerId !== event.pointerId) return;
        if (e.buttons & 1) place(e, true);
        else gesture.abort();
      },
      until,
    );
    for (const type of ["pointerup", "pointercancel"])
      doc.addEventListener(type, () => gesture.abort(), until);
  }
  const paragraphWell = alignmentWell();
  for (const choice of ALIGNMENTS) {
    const b = action("Align " + choice, "", () => {
      const { first, last } = paragraphRange(
        input.value,
        selected.start,
        selected.end,
      );
      for (let i = first; i <= last; i++) lineAlignments[i] = choice;
      collapse();
      input.focus();
      input.setSelectionRange(selected.start, selected.end);
      update();
    });
    setMarkup(b, icon("align-" + choice));
    alignmentButtons.set(choice, b);
    paragraphWell.append(b);
  }
  if (verticalAlign) {
    const verticalWell = alignmentWell();
    for (const choice of ["top", "middle", "bottom"]) {
      const b = action("Align " + choice, "", () => {
        verticalAlign = choice;
        syncVertical();
        collapse();
        input.focus();
        update();
      });
      setMarkup(b, icon("align-" + choice));
      verticalButtons.set(choice, b);
      verticalWell.append(b);
    }
  }
  syncVertical();
  wrapper.append(alignmentGroup);
  function syncAlignment() {
    const { first } = paragraphRange(
      input.value,
      input.selectionStart,
      input.selectionEnd,
    );
    const current = lineAlignments[first] || alignment;
    setMarkup(toggle, icon("align-" + current));
    for (const [choice, b] of alignmentButtons)
      b.setAttribute("aria-pressed", String(choice === current));
    surface.refreshAlignment();
  }
  function refreshLinks(clickedLink) {
    surface.revealLinkAtCaret(clickedLink);
    const raw = surface.rawLink();
    if (
      raw &&
      raw.node.textContent === raw.node.dataset.rawLink &&
      !/\[\[[^|\]]*\^/.test(raw.node.textContent)
    )
      picker.close();
    else picker.refresh();
  }
  on(doc, "selectionchange", () => {
    if (doc.activeElement === input) {
      remember();
      refreshLinks();
    }
  });
  on(input, "keyup", remember);
  on(input, "click", (e) => {
    if (e.metaKey || e.ctrlKey) return;
    refreshLinks(e.target.closest("[data-text-link]"));
    remember();
  });
  on(input, "input", (e) => {
    if (!e.isComposing) surface.cleanPlaceholders();
    if (
      !e.isComposing &&
      e.inputType !== "insertReplacementText" &&
      e.data?.length > 1 &&
      e.data === input.textContent
    ) {
      input.value = e.data;
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (
      !e.isComposing &&
      e.inputType !== "insertReplacementText" &&
      /[*_=\]`)$]/.test(e.data || "")
    )
      surface.normalize();
    remember();
    update();
    if (!e.isComposing) refreshLinks();
  });
  on(input, "compositionend", () => {
    surface.normalize();
    remember();
    update();
  });
  const handleKeyDown = (e) => {
    e.stopPropagation();
    if (e.isComposing || e.keyCode === 229) return;
    remember();
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      editWebLink();
      return;
    }
    if (picker.keydown(e)) return;
    if (e.key === "Tab" && !mod && !e.altKey) {
      const result = indentList(
        input.value,
        selected.start,
        selected.end,
        e.shiftKey,
        outlineStyle,
      );
      if (result) {
        e.preventDefault();
        replace(result);
        return;
      }
    }
    if (
      !mod &&
      !e.shiftKey &&
      ["ArrowLeft", "ArrowRight"].includes(e.key) &&
      surface.enterLink(e.key)
    ) {
      e.preventDefault();
      remember();
      return;
    }
    if (
      !mod &&
      !e.shiftKey &&
      e.key === "Enter" &&
      surface.finishRevealedLink()
    ) {
      e.preventDefault();
      picker.close();
      remember();
      update();
      return;
    }
    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      input.select();
      remember();
      return;
    }
    if (mod && ["Home", "End"].includes(e.key)) {
      e.preventDefault();
      const at = e.key === "Home" ? 0 : input.value.length;
      input.setSelectionRange(at, at);
      remember();
      return;
    }

    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      const next = historyIndex + (e.shiftKey ? 1 : -1);
      if (next < 0 && onUndoPast) return onUndoPast();
      if (next >= 0 && next < history.length) {
        historyIndex = next;
        const h = history[next];
        restoring = true;
        input.value = h.value;
        lineAlignments = [...h.alignments];
        setFontSize(h.size);
        previousValue = h.value;
        input.setSelectionRange(h.start, h.end);
        remember();
        update();
        restoring = false;
      }
      return;
    }
    if (mod && ["b", "i"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      wrap(e.key.toLowerCase() === "b" ? "**" : "*");
      return;
    }
    if (mod && e.shiftKey && e.key.toLowerCase() === "h") {
      e.preventDefault();
      wrap("==");
      return;
    }
    const pairs = { "(": ")", "[": "]", "{": "}", '"': '"' };
    if (!mod && pairs[e.key] && selected.end > selected.start) {
      e.preventDefault();
      wrap(e.key, pairs[e.key]);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
      return;
    }
    if (e.key === "Enter" && !e.isComposing) {
      const continuation =
        !mod &&
        !e.shiftKey &&
        continueList(input.value, selected.start, selected.end, outlineStyle);
      if (continuation) {
        e.preventDefault();
        replace(continuation);
        return;
      }
      if (!e.shiftKey || mod) {
        e.preventDefault();
        onCommit();
      }
    }
  };
  on(input, "keydown", handleKeyDown);
  on(scrubber.field, "keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z")
      handleKeyDown(e);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      input.focus();
    }
  });
  on(
    doc.defaultView,
    "keydown",
    (e) => {
      const mod = e.metaKey || e.ctrlKey,
        key = e.key.toLowerCase();
      if (
        input.contains(e.target) &&
        mod &&
        (["a", "b", "i", "k", "z", "home", "end"].includes(key) ||
          (e.shiftKey && key === "h") ||
          key === "enter")
      )
        handleKeyDown(e);
    },
    { capture: true },
  );
  on(wrapper, "pointerdown", (e) => e.stopPropagation());
  on(wrapper, "dblclick", (e) => e.stopPropagation());
  on(input, "pointerdown", (e) => {
    e.stopPropagation();
    const link = e.target.closest("[data-text-link]");
    if (link && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onOpenLink?.(link.dataset.textLink, link.dataset.internal === "true");
    }
  });
  on(input, "copy", (e) => e.stopPropagation());
  on(input, "cut", (e) => e.stopPropagation());
  on(input, "dblclick", (e) => e.stopPropagation());
  on(input, "paste", (e) => {
    e.preventDefault();
    e.stopPropagation();
    remember();
    const text = e.clipboardData.getData("text/plain");
    replace({
      value:
        input.value.slice(0, selected.start) +
        text +
        input.value.slice(selected.end),
      start: selected.start + text.length,
      end: selected.start + text.length,
    });
  });
  on(input, "blur", () => {
    picker.close();
    surface.finishRevealedLink(false);
  });
  on(input, "wheel", (e) => e.stopPropagation());
  on(overflow, "pointerdown", (e) => e.preventDefault());
  on(overflow, "click", () => {
    if (onExpand) {
      onExpand();
      input.focus();
      update();
      return;
    }
    expanded = !expanded;
    wrapper.classList.toggle("atlasweave-editor-expanded", expanded);
    input.focus();
    update();
  });
  wrapper.classList.add("atlasweave-inplace-tools");
  syncAlignment();
  return {
    input,
    wrapper,
    update,
    placeTools,
    setFontSize,
    setDisplaySize(size) {
      input.style.fontSize = size + "px";
      input.style.lineHeight = Math.ceil(size * 1.4) + "px";
    },
    placeCaret(x, y) {
      const direct = doc.caretRangeFromPoint?.(x, y);
      const range =
        direct && input.contains(direct.startContainer)
          ? direct
          : nearestCaret(x, y);
      if (!range) {
        input.setSelectionRange(input.value.length, input.value.length);
        return;
      }
      const selection = doc.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      remember();
    },
    getAlignments: () => lineAlignments,
    getOutlineStyle: () => outlineStyle,
    getVerticalAlign: () => verticalAlign,
    setOutlineStyle: (style) => (outlineStyle = style),
    remove: () => {
      localAbort.abort();
      signal.removeEventListener("abort", abortEditor);
      input.remove();
      wrapper.remove();
    },
  };
}
