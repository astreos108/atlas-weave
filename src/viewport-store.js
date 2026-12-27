const KEY = "atlasweave-viewports";
const LIMIT = 200;
/**
 * Where each board was last looked at, on this device only. It lives in
 * Obsidian's per-vault local storage: never in the board, never synced.
 */
export function createViewportStore(app) {
  const read = () => {
    const stored = app.loadLocalStorage?.(KEY);
    return Array.isArray(stored) ? stored : [];
  };
  const write = (entries) => app.saveLocalStorage?.(KEY, entries.slice(-LIMIT));
  return {
    get(path) {
      const viewport = read().find((entry) => entry?.path === path)?.viewport;
      return viewport ? { viewport } : undefined;
    },
    set(path, viewport) {
      if (!path) return;
      write([
        ...read().filter((entry) => entry?.path !== path),
        { path, viewport },
      ]);
    },
    rename(from, to) {
      const found = this.get(from);
      if (!found || from === to) return;
      write(read().filter((entry) => entry?.path !== from));
      this.set(to, found.viewport);
    },
  };
}
