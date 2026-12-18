import { loadMermaid } from "obsidian";

// The host owns this shared renderer and its theme. Never initialize it here.
export default {
  async parse(source) {
    const mermaid = await loadMermaid();
    return mermaid.parse(source);
  },
  async render(id, source) {
    const mermaid = await loadMermaid();
    return mermaid.render(id, source);
  },
};
