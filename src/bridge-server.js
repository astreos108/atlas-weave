import { Platform } from "obsidian";
import { createKeyedQueue } from "./workflows/save-queue.js";
import mermaid from "./mermaid-renderer.js";
import { BRIDGE_CAPABILITIES, BRIDGE_TOOLS } from "./bridge-contract.js";
import {
  safeVaultPath,
  applyOperations,
  expandedSource,
  newBoardSource,
  validateModel,
} from "./bridge-operations.js";
import { boardChanges, rebaseOperations } from "./domain/concurrent-edits.js";
import { overlaps } from "./domain/auto-placement.js";
import { parse, serialize } from "./model.js";
import { noteTargets } from "./note-links.js";
const VIEW = "atlasweave";
export function createBoardService(app, plugin, hash) {
  const serializeWrite = createKeyedQueue();
  const leavesOf = (path) =>
    app.workspace
      .getLeavesOfType(VIEW)
      .filter((leaf) => leaf.view.file?.path === path);
  /** The open board an edit should appear in: the one in use, or the first. */
  function openBoard(path) {
    const leaves = leavesOf(path).filter((leaf) => leaf.view.board);
    const active = app.workspace.getMostRecentLeaf?.();
    return (leaves.find((leaf) => leaf === active) || leaves[0])?.view.board;
  }
  // Versions handed out lately, so a late edit can be compared with its base.
  const versions = new Map();
  function remember(source) {
    const revision = hash(source);
    versions.delete(revision);
    versions.set(revision, source);
    if (versions.size > 60) versions.delete(versions.keys().next().value);
    return revision;
  }
  function fileAt(path, ext) {
    safeVaultPath(path, ext);
    const file = app.vault.getAbstractFileByPath(path);
    if (!file || file.extension !== ext) throw new Error("File not found");
    return file;
  }
  /** Reading never ends what the person is typing. */
  async function sourceOf(path) {
    const file = fileAt(path, "board");
    return (
      openBoard(path)?.getSource() ?? (await app.vault.read(file))
    ).trim();
  }
  async function read(path) {
    const source = await sourceOf(path);
    return {
      path,
      source,
      revision: remember(source),
      model: parse(source),
      selection: openBoard(path)?.snapshot() || null,
    };
  }
  /** The parts of a board an assistant needs after its own edit. */
  function brief({ path, revision, model, selection }, before) {
    const changes = boardChanges(before, model);
    const placed = new Set([
      ...(changes.added || []),
      ...Object.entries(changes.updated || {})
        .filter(([, fields]) =>
          fields.some((key) => ["position", "size"].includes(key)),
        )
        .map(([id]) => id),
    ]);
    return {
      path,
      revision,
      changes,
      shapes: (model?.nodes || [])
        .filter((n) => placed.has(n.id))
        .map(({ id, position, size }) => ({ id, position, size })),
      overlaps: model ? overlaps(model, placed) : [],
      selection,
    };
  }
  async function validate(source) {
    if (typeof source !== "string" || source.length > 200000 || !source.trim())
      throw new Error("Mermaid source must contain 1–200000 characters");
    await mermaid.parse(source);
    const model = parse(source);
    if (model) validateModel(model);
  }
  /**
   * `make(source, late)` returns the next source. `late` is set when the person
   * changed the board after the assistant read it: the version it read, and the
   * board as it is now.
   */
  async function write(path, expectedRevision, make, options = {}) {
    return serializeWrite(path, async () => {
      let base = null,
        started = null;
      const prepare = (source, model = parse(source)) => {
        if (hash(source.trim()) !== expectedRevision) {
          base = options.merge ? versions.get(expectedRevision) : null;
          if (!base)
            throw new Error(
              "Revision conflict: read the board again before changing it",
            );
        }
        started = parse(source);
        return make(
          model ? serialize(model) : source,
          base && { base, started },
        );
      };
      const board = openBoard(path);
      if (board) {
        if (options.source !== undefined) await validate(options.source);
        await writeLive(path, board, prepare);
      } else await writeFile(path, prepare);
      const after = await read(path);
      const merged = base
        ? { mergedWith: boardChanges(parse(base), started) }
        : {};
      return {
        ...(options.brief ? brief(after, started) : after),
        ...merged,
      };
    });
  }
  /** The board on screen changes first and saves itself, as with any edit. */
  async function writeLive(path, board, prepare) {
    const others = leavesOf(path).filter(
      (leaf) => leaf.view.board && leaf.view.board !== board,
    );
    for (const leaf of others) {
      await leaf.view.board.flush();
      if (leaf.view.board.getSource().trim() !== board.getSource().trim())
        throw new Error(
          "Revision conflict: this board is open twice with different content",
        );
    }
    await board.applyLive(prepare);
    for (const leaf of others) await leaf.view.onLoadFile(leaf.view.file);
  }
  async function writeFile(path, prepare) {
    if (leavesOf(path).length)
      throw new Error("The board is still opening. Try again in a moment");
    const file = fileAt(path, "board"),
      before = (await app.vault.read(file)).trim(),
      source = prepare(before);
    await validate(source);
    await app.vault.process(file, (current) => {
      if (current.trim() !== before)
        throw new Error(
          "Revision conflict: board changed while preparing the edit",
        );
      return source + "\n";
    });
    // Someone may have opened the board while this was being saved.
    for (const leaf of leavesOf(path)) await leaf.view.onLoadFile(file);
  }
  async function show(file) {
    const [leaf] = leavesOf(file.path);
    if (leaf) await app.workspace.revealLeaf(leaf);
    else await plugin.openBoard(file);
  }
  /** Resolves when the person changes the board, or when time is up. */
  async function waitForChange({ path, revision, seconds = 25 }) {
    const deadline = Date.now() + seconds * 1000;
    while (hash(await sourceOf(path)) === revision && Date.now() < deadline) {
      if (plugin.disposed || !plugin.settings?.bridgeEnabled)
        throw new Error("The board bridge was turned off");
      await new Promise((resolve) => window.setTimeout(resolve, 300));
    }
    const now = await read(path);
    const base = versions.get(revision);
    return {
      path,
      changed: now.revision !== revision,
      revision: now.revision,
      changes:
        base === undefined
          ? { source: true }
          : boardChanges(parse(base), now.model),
      selection: now.selection,
    };
  }
  const handlers = {
    board_get_capabilities: async () => ({
      ...BRIDGE_CAPABILITIES,
      vault: app.vault.getName(),
    }),
    board_list: async (a) =>
      plugin.vaultSearch
        .boards()
        .filter((f) =>
          f.path.toLowerCase().includes((a.query || "").toLowerCase()),
        )
        .slice(0, a.limit || 50)
        .map((f) => ({ path: f.path, title: f.basename })),
    board_read: (a) => read(a.path),
    board_create: async (a) => {
      safeVaultPath(a.path, "board");
      if (app.vault.getAbstractFileByPath(a.path))
        throw new Error("Board already exists; use a guarded edit instead");
      const source = newBoardSource(a);
      await validate(source);
      const parts = a.path.split("/");
      parts.pop();
      let parent = "";
      for (const part of parts) {
        parent += (parent ? "/" : "") + part;
        if (!app.vault.getAbstractFileByPath(parent))
          await app.vault.createFolder(parent);
      }
      const file = await app.vault.create(a.path, source + "\n");
      if (a.open !== false) await plugin.openBoard(file);
      return read(a.path);
    },
    board_apply: (a) =>
      write(
        a.path,
        a.expectedRevision,
        (source, late) =>
          applyOperations(
            source,
            late
              ? rebaseOperations(parse(late.base), late.started, a.operations)
              : a.operations,
          ),
        { merge: true, brief: a.brief },
      ),
    board_expand_branch: (a) =>
      write(a.path, a.expectedRevision, (s) => expandedSource(s, a), {
        merge: true,
        brief: a.brief,
      }),
    board_replace_source: (a) =>
      write(a.path, a.expectedRevision, () => a.source.trim(), {
        source: a.source,
      }),
    board_wait_for_change: waitForChange,
    board_open: async (a) => {
      await show(fileAt(a.path, "board"));
      return { path: a.path, opened: true };
    },
    board_search_notes: async (a) => {
      const query = a.query.toLowerCase();
      return plugin.vaultSearch
        .notes()
        .filter((f) => {
          const aliases =
            app.metadataCache.getFileCache(f)?.frontmatter?.aliases;
          return (f.path + " " + JSON.stringify(aliases || ""))
            .toLowerCase()
            .includes(query);
        })
        .slice(0, a.limit || 30)
        .map((f) => ({ path: f.path, title: f.basename }));
    },
    board_note_targets: async (a) => noteTargets(app, fileAt(a.path, "md")),
    board_read_note: async (a) => {
      const text = await app.vault.read(fileAt(a.path, "md")),
        lines = text.split("\n"),
        start = (a.startLine || 1) - 1,
        count = a.lineCount || 200;
      return {
        path: a.path,
        startLine: start + 1,
        totalLines: lines.length,
        text: lines.slice(start, start + count).join("\n"),
      };
    },
  };
  return async function call(name, args = {}) {
    const spec = BRIDGE_TOOLS.find((t) => t.name === name);
    if (!spec) throw new Error("Unknown Board tool");
    if (!args || typeof args !== "object" || Array.isArray(args))
      throw new Error("arguments must be an object");
    for (const key of Object.keys(args))
      if (!spec.inputSchema.properties[key])
        throw new Error(`Unexpected argument: ${key}`);
    for (const key of spec.inputSchema.required)
      if (args[key] === undefined) throw new Error(`Missing argument: ${key}`);
    for (const [key, value] of Object.entries(args)) {
      const rule = spec.inputSchema.properties[key];
      if (
        (rule.type === "string" && typeof value !== "string") ||
        (rule.type === "boolean" && typeof value !== "boolean") ||
        (rule.type === "integer" && !Number.isInteger(value)) ||
        (rule.type === "array" && !Array.isArray(value)) ||
        (rule.type === "object" &&
          (!value || typeof value !== "object" || Array.isArray(value)))
      )
        throw new Error(`Invalid argument: ${key}`);
      if (
        (rule.minimum !== undefined && value < rule.minimum) ||
        (rule.maximum !== undefined && value > rule.maximum)
      )
        throw new Error(`Argument out of bounds: ${key}`);
    }
    if (
      ["board_search_notes", "board_note_targets", "board_read_note"].includes(
        name,
      ) &&
      !plugin.settings?.bridgeReadNotes
    )
      throw new Error("MCP note access is disabled in Board settings");
    return handlers[name](args);
  };
}
const serializeDiscovery = createKeyedQueue();

export async function startBridge(app, plugin) {
  if (Platform.isDesktopApp) {
    const http = require("node:http"),
      crypto = require("node:crypto");
    const secretId = "atlasweave-mcp-pairing";
    let key = app.secretStorage.getSecret(secretId);
    if (!key) {
      key = crypto.randomBytes(32).toString("hex");
      app.secretStorage.setSecret(secretId, key);
    }
    if (!/^[a-f0-9]{64}$/.test(key))
      throw new Error("Invalid AtlasWeave pairing key in Secret storage");
    const session = crypto.randomBytes(32).toString("hex"),
      hash = (source) =>
        crypto.createHash("sha256").update(source).digest("hex"),
      call = createBoardService(app, plugin, hash);
    const { adapter, configDir } = app.vault;
    const configPath = `${configDir}/plugins/${plugin.manifest.id}/bridge.json`;
    let token;
    const server = http.createServer(async (req, res) => {
      const send = (code, value) => {
        res.writeHead(code, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(value));
      };
      const auth = Buffer.from(req.headers.authorization || ""),
        expected = Buffer.from("Bearer " + token);
      if (
        !token ||
        req.headers.origin !== undefined ||
        auth.length !== expected.length ||
        !crypto.timingSafeEqual(auth, expected)
      ) {
        send(403, { error: "Forbidden" });
        return;
      }
      if (req.method !== "POST" || req.url !== "/rpc") {
        send(404, { error: "Not found" });
        return;
      }
      try {
        let bytes = 0,
          chunks = [];
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 1048576) {
            send(413, { error: "Request too large" });
            return;
          }
          chunks.push(chunk);
        }
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")),
          result = await call(parsed.name, parsed.arguments);
        send(200, { result });
      } catch (e) {
        send(400, { error: e.message });
      }
    });
    server.requestTimeout = 15000;
    server.headersTimeout = 10000;
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    server.unref();
    const port = server.address().port;
    const sign = (role) =>
      crypto
        .createHmac("sha256", key)
        .update(`${role}:${port}:${session}`)
        .digest("hex");
    token = sign("client");
    // The discovery file authenticates the endpoint without granting access.
    const discovery = { version: 2, port, session, proof: sign("server") };
    try {
      await serializeDiscovery(adapter, () =>
        adapter.write(configPath, JSON.stringify(discovery)),
      );
    } catch (error) {
      server.close();
      throw error;
    }
    return {
      call,
      configPath,
      copyPairingKey() {
        return navigator.clipboard.writeText(key);
      },
      close() {
        token = null;
        server.close();
        return serializeDiscovery(adapter, async () => {
          const current = JSON.parse(await adapter.read(configPath));
          if (current.session === session) await adapter.remove(configPath);
        }).catch(() => {});
      },
    };
  }
  throw new Error("MCP bridge requires desktop Obsidian");
}
