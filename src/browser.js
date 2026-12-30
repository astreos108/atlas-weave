import { mount } from "./canvas.js";
import { INITIAL } from "./model.js";
import "../styles.css";
import "./browser.css";
const key = "atlasweave-board-v1";
let saved;
try {
  saved = JSON.parse(localStorage.getItem(key));
} catch {
  /* Ignore corrupt demo storage and start with a new board. */
}
mount(document.querySelector("#app"), {
  background: localStorage.getItem("atlasweave-board-background") || "ivory",
  showGrid: localStorage.getItem("atlasweave-board-grid") !== "false",
  setAppearance: ({ background, showGrid }) => {
    localStorage.setItem("atlasweave-board-background", background);
    localStorage.setItem("atlasweave-board-grid", String(showGrid));
  },
  counterEnabled: localStorage.getItem("atlasweave-board-counter") === "true",
  characterTarget:
    Number(localStorage.getItem("atlasweave-board-character-target")) || 280,
  setTextPreferences: ({ counterEnabled, characterTarget }) => {
    localStorage.setItem("atlasweave-board-counter", String(counterEnabled));
    localStorage.setItem(
      "atlasweave-board-character-target",
      String(characterTarget),
    );
  },
  snap: localStorage.getItem("atlasweave-snap") !== "false",
  setSnap: (value) => localStorage.setItem("atlasweave-snap", String(value)),
  showMinimap: localStorage.getItem("atlasweave-minimap") !== "false",
  setMinimap: (value) =>
    localStorage.setItem("atlasweave-minimap", String(value)),
  theme: localStorage.getItem("atlasweave-theme") || "light",
  setTheme: (theme) => localStorage.setItem("atlasweave-theme", theme),
  source: saved?.source || INITIAL,
  title: saved?.title || "A little room to think",
  save: async (source, title) =>
    localStorage.setItem(key, JSON.stringify({ source, title })),
});
