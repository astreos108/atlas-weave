import {
  backgroundHex,
  DEFAULT_BOARD_PAPER,
  paperColors,
} from "../appearance.js";
import { snapPoint } from "../connector-routing.js";
export function createBoardPreferences({
  root,
  $,
  signal,
  options,
  refreshView,
  refreshEditor,
  status,
}) {
  let snapping = options.snap !== false;
  const system = root.ownerDocument.defaultView.matchMedia(
    "(prefers-color-scheme: dark)",
  );
  let mode = options.theme || "light",
    light = backgroundHex(options.background) || DEFAULT_BOARD_PAPER,
    dark = backgroundHex(options.darkBackground) || "#1c1c1e";
  system.addEventListener(
    "change",
    () => {
      if (mode === "system") setTheme(mode, false);
    },
    { signal },
  );
  function setTheme(choice, save = true) {
    mode = choice;
    const theme =
      mode === "system" ? (system.matches ? "dark" : "light") : mode;
    root.dataset.theme = theme;
    for (const mode of ["light", "dark"])
      root
        .querySelector(`[data-action=${mode}]`)
        .setAttribute("aria-pressed", String(mode === theme));
    if (root.dataset.background) {
      setAppearance({}, false);
    }
    refreshView();
    if (save)
      Promise.resolve(options.setTheme?.(mode)).catch(() =>
        status("Could not save theme preference.", true),
      );
  }
  setTheme(options.theme || "light", false);
  function setAppearance(patch, save = true) {
    if (patch.palette) root.dataset.palette = patch.palette;
    if (patch.darkBackground)
      dark = backgroundHex(patch.darkBackground) || dark;
    if (patch.background) light = backgroundHex(patch.background) || light;
    const background =
        options.managedSettings && root.dataset.theme === "dark" ? dark : light,
      showGrid = patch.showGrid ?? root.dataset.grid !== "false";
    root.dataset.background = background;
    root.dataset.grid = String(showGrid);
    const colors = paperColors(background, root.dataset.theme);
    root.style.setProperty("--paper", colors.paper);
    root.style.setProperty("--grid", colors.grid);
    $(".atlasweave-background-hex").value = background;
    for (const button of root.querySelectorAll("button[data-background]")) {
      const swatch = backgroundHex(button.dataset.background);
      button.style.setProperty("--swatch", swatch);
      button.setAttribute("aria-pressed", String(swatch === background));
    }
    $("[data-action=grid]").setAttribute("aria-pressed", String(showGrid));
    refreshView();
    if (save)
      Promise.resolve(options.setAppearance?.({ background, showGrid })).catch(
        () => status("Could not save background preference.", true),
      );
  }
  setAppearance(
    {
      palette: options.palette || "studio",
      background: options.background || "ivory",
      showGrid: options.showGrid !== false,
    },
    false,
  );
  onBackgroundInput();
  function onBackgroundInput() {
    const input = $(".atlasweave-background-hex");
    input.addEventListener(
      "change",
      () => {
        const color = backgroundHex(input.value);
        input.setAttribute("aria-invalid", String(!color));
        if (color) setAppearance({ background: color });
      },
      { signal },
    );
    input.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Enter") {
          e.stopPropagation();
          input.blur();
        }
      },
      { signal },
    );
  }
  let textPreferences = {
    counterEnabled: options.counterEnabled === true,
    characterTarget: options.characterTarget || 280,
  };
  function setTextPreferences(patch, save = true) {
    textPreferences = { ...textPreferences, ...patch };
    textPreferences.characterTarget = Math.max(
      1,
      Math.min(
        10000,
        Math.round(Number(textPreferences.characterTarget) || 280),
      ),
    );
    $("[data-action=counter]").setAttribute(
      "aria-pressed",
      String(textPreferences.counterEnabled),
    );
    $(".atlasweave-character-target").value = textPreferences.characterTarget;
    $(".atlasweave-character-target").hidden = !textPreferences.counterEnabled;
    refreshEditor();
    if (save)
      Promise.resolve(options.setTextPreferences?.(textPreferences)).catch(() =>
        status("Could not save text preferences.", true),
      );
  }
  setTextPreferences({}, false);
  $(".atlasweave-character-target").addEventListener(
    "change",
    (e) => setTextPreferences({ characterTarget: e.target.value }),
    { signal },
  );
  function setSnap(value, save = true) {
    snapping = value;
    root.dataset.snap = String(value);
    $("[data-action=snap]").setAttribute("aria-pressed", String(value));
    if (save)
      Promise.resolve(options.setSnap?.(value)).catch(() =>
        status("Could not save grid preference.", true),
      );
  }
  setSnap(snapping, false);
  const snapped = (p, e = {}) => snapPoint(p, snapping && !e.altKey);

  return {
    setTheme,
    setAppearance,
    setTextPreferences,
    setSnap,
    snapped,
    get snapping() {
      return snapping;
    },
    get textPreferences() {
      return textPreferences;
    },
  };
}
