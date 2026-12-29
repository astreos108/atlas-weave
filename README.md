# AtlasWeave

Paste a Mermaid flowchart into Obsidian, move the boxes by hand and click a link to jump to the exact paragraph behind an idea. Your diagram stays in your vault as editable Mermaid text.

[Install AtlasWeave from Community Plugins](https://community.obsidian.md/plugins/atlasweave) · [Manual install](#manual-install) · [Report a problem](https://github.com/astreos108/atlas-weave/issues)

![A coffee flowchart pasted into AtlasWeave. Moving the boxes reroutes the arrows. Clicking Taste again opens the highlighted grind test in the brew log.](research/paste-to-passage.gif)

I built AtlasWeave because I liked making diagrams in Whimsical and Miro, and I wanted to do that where I already kept my notes. I also wanted to be able to read the connections in plain text without having to write Mermaid syntax every time I changed my mind.

AtlasWeave is free and open source for desktop Obsidian. The optional local MCP bridge is off by default. [Support development on Ko-fi](https://ko-fi.com/theprasanjitsahoo)

AtlasWeave is an independent project, unaffiliated with Whimsical, Miro or Obsidian.

## What it does

- Drag, resize and edit shapes directly. Resize a single side or a corner.
- Draw connections by dragging from centered ports; reconnect endpoints and adjust bends, segments and labels.
- Auto, straight and right-angle connectors, colors, wrapping labels, endpoint gaps, rounded elbows, automatic port/lane separation and crossing hops.
- Box/Shift selection, group move, duplicate, undo/redo, alignment guides and grid snapping. Alt bypasses snapping/guides. Alignment to another object takes priority over grid alignment.
- Genuine frames with saved membership. Drag a frame's title, above its box, to move it and its contents. Removing a frame keeps its contents. Frames can contain other frames.
- Align left/center/right/top/middle/bottom and distribute horizontal/vertical gaps from the selection toolbar.
- Four-direction quick add, Tab-to-add-child, hex backgrounds with Ivory/Ice/Sage shortcuts, optional dots, light/dark modes, keyboard presentation, floating filename rename and offscreen recovery.
- Paste Mermaid directly or through right-click → Paste. Import files. Copy selected shapes as Mermaid, PNG or SVG.
- Link to vault notes, headings and blocks. Optional external MCP bridge and reusable assistant skill.
- Optional character counter with a personal soft target; typing is never blocked. Live in-place text editing stays open across app/tab switches.
- Basic Markdown text: `**bold**`, `*italic*`, `==highlight==`, inline code, `[[Note|alias]]` and `[label](https://example.com)`. Click links on the board, or Command/Ctrl-click while editing. Note titles and aliases appear as link text.
- Numbered/bullet list tools, selection wrapping with brackets/parentheses, text undo/redo and per-paragraph left/center/right/justify alignment. Select text or place the caret in a paragraph, then use the floating text toolbar; changes display immediately.
- Double-click a selected shape border/handle to fit text. Overflow keeps the full source and shows an ellipsis; the editing chevron expands the field. Frame titles edit from the header; double-click empty interior space to add a member.

## Rendering and editing

AtlasWeave uses [Pele](https://pele.run/) for diagram parsing and seed rendering, with a Mermaid compatibility fallback for syntax Pele rejects. The editor then projects its own rich text, frames, connector routes and saved geometry over editable boards. Native Obsidian rendering and AtlasWeave solve different jobs: viewing a diagram versus visually authoring and revising it. Source-only previews follow the board theme. Saved Mermaid and Board layout metadata remain unchanged by the renderer adapter.

## Install

In desktop Obsidian, open **Settings → Community plugins → Browse**, search for **AtlasWeave**, then choose **Install** and **Enable**. You can also [open the Community listing](https://community.obsidian.md/plugins/atlasweave).

### Manual install

1. Download `main.js`, `manifest.json` and `styles.css` from a [release](https://github.com/astreos108/atlas-weave/releases).
2. Create `CONFIG_DIR/plugins/atlasweave/` inside your vault and put the files there. `CONFIG_DIR` is your vault configuration folder, usually `.obsidian`.
3. Enable **AtlasWeave** under Community plugins. Use the ribbon's easel icon or the **New board** command.

The plugin ID is `atlasweave`. Install it in the matching folder and update MCP bridge paths to that folder. Initial public support is **desktop Obsidian 1.13.0+**. Mobile is not declared supported until tested; desktop-only clipboard and optional transport adapters are guarded separately.

Existing Markdown notes with a Mermaid block can open through **Open current note as board**. Other Markdown content and later Mermaid blocks are retained. Conflicting saves are rejected rather than overwritten. Unsaved failed saves are retained in plugin data and can be restored **as a separate board** from plugin settings.

## Everyday controls

The first board you open after a new install has a short guide. To see it again, use **More board options → Show the guide** or the **Show the board guide** command.

| Action | Control |
|---|---|
| Move / select | Drag a shape; Shift-click adds/removes from selection; drag blank canvas for a box selection |
| Edit | Double-click shape/label; click away or press Enter to save, Shift+Enter adds a line; Escape cancels |
| Add shapes | R card, O pill, D decision, T label, B table, K code, M LaTeX, L line; then click and type |
| Insert into a connection | Select it → Insert idea, or drop an unconnected card on the line |
| Keyboard map | Tab child, Shift+Enter sibling, arrows move, Enter edits, Shift+T tidies the branch |
| Connect | Drag a centered port onto a shape; drop on blank canvas to add a connected shape |
| Route | Select connector, then drag endpoints, bend/segment handles or label |
| Resize | Corner or side grips; opposite edge stays fixed. Option holds the center; Cmd/Ctrl turns snapping off |
| Frame | Select shapes → Frame selection; move the frame by its title area |
| Arrange | Multi-select → Arrange menu |
| Duplicate selection | Cmd+D or Ctrl+D |
| Quick add | Plus controls around a selected shape or Tab |
| Copy PNG | Cmd/Ctrl+Shift+C; only selection, or all content when nothing is selected |
| Copy SVG | Right-click / More → Copy as SVG; Cmd/Ctrl+Alt+Shift+C also works |
| Copy editable objects | Cmd/Ctrl+C copies Mermaid; Cmd/Ctrl+V pastes additional shapes |
| Navigate | Space-drag / Pan tool; wheel pans; Cmd/Ctrl+wheel zooms; Cmd/Ctrl+0 fits |
| Minimap | Appears above the zoom controls when the board is larger than the view; click or drag in it to move |
| Rename | Click the small floating filename at upper left |
| Recovery | Zoom to content appears when you pan away |

Board shortcuts apply inside the Board surface; no global default hotkeys are registered. PNG copying uses up to 2× resolution, capped at 8192 pixels on the longest side. SVG includes styles/markers and excludes editing handles; target applications differ in their vector clipboard support.

Choose System, Light or Dark and individual paper colors under Settings → AtlasWeave. For tables, select the table and use Table color. Right-click a row or column handle to delete it.

## Mermaid ownership and compatibility

Each `.board` file is plain Mermaid. `%% board-layout:` comments preserve positions, sizes, routes, label offsets, links and explicit frame membership. Version 4 adds frames; versions 1–3 remain readable. Regular Mermaid renders the underlying graph using its own layout; it does not restore Board's free positioning or interactive containers. Color uses standard Mermaid styles where possible.

Editable flowcharts support rectangles, pills, decisions and frames. Basic non-nested Mermaid subgraphs import as frames. Unsupported subgraph syntax, sequence/class/state/ER diagrams and other Mermaid types remain renderable/editable as source. Source-only paste requires an empty board and never replaces an existing visual graph implicitly. Supported bounds are 300 objects, 1,000 connectors and 200,000 source characters; split larger maps into linked boards.

### Clipboard limits

Direct paste is implemented for Board/Mermaid, plain/rich text, basic Excalidraw JSON, basic tldraw JSON records, and SVG rectangles/circles/ellipses/text. Proprietary/compressed clipboard formats, complex paths, imported SVG connectors, rotations, freehand and raster images are **not fully supported**. Native editable paste from every version of Canva, FigJam, Lucidchart/Lucidspark, Miro, Mural, tldraw and Visio is not promised. Unsupported content gets an explanatory error/omission notice. Image-bearing Mermaid source is rejected before rendering to prevent implicit external asset requests. [Full compatibility and future work](research/whimsical-release-review.md).

Native frames store membership, not spatial proximity. Resizing a frame does not scale or clip its children; it may be resized around them. Connector lanes, gaps and hops are visual projections and do not add relationships. Dense maps and manually overlapping routes can still need manual correction.

Vault links open native notes/headings/blocks. `.board` links do **not** yet participate in automatic Markdown backlink indexing or target-rename rewriting.

## External assistants through MCP

There is **no embedded AI, model client or provider API key**. The bridge is **off by default**. Enable **External MCP bridge** in AtlasWeave settings only if needed. Separately enable **Allow MCP note reading** if your assistant needs vault excerpts. The assistant is responsible for its own model connection and any data it sends to its provider.

Existing MCP users must update the standalone adapter and plugin together. Copy the pairing key from AtlasWeave settings and set `ATLASWEAVE_BRIDGE_KEY` in the MCP server’s private environment. Restart the assistant. Keep the key out of shared configuration and version control.

Install this checkout's dependencies with `npm ci`, then configure your MCP client:

```json
{
  "command": "node",
  "args": ["/path/to/atlas-weave/mcp/server.mjs", "--bridge-file", "/path/to/vault/CONFIG_DIR/plugins/atlasweave/bridge.json"]
}
```

### Draw together, live

Open a board, then ask your assistant to draw on it, for example: "Draw my launch plan on this board, step by step, while I edit it." The assistant uses its tools and does not need your mouse or screen. Each step appears on the open board and is one undo. Keep working at the same time: your text editor, selection and view stay as they are. Edits to different things are merged. An edit to something you just changed is refused, and the assistant must read the board again.

### Tools

The twelve tools expose capabilities, board listing/read/create/edit/branch expansion/open, waiting for your next change, and opt-in note search/targets/excerpts. Every existing-board write needs a revision returned by `board_read`. Every semantic operation requires `type`:

```json
{"type":"create_frame","id":"mechanism","label":"Mechanism","ids":["a","b"]}
```

The [AtlasWeaver skill](skills/atlasweaver/SKILL.md) teaches map selection, source grounding, native frames, visual checks, relationship clarity and conflict handling. Copy its folder to your assistant's skills directory. Setup and fallback CLI usage are in its [reference](skills/atlasweaver/references/bridge-and-storage.md).

## Privacy and access disclosures

- **Vault read/write:** your board files and settings/recovery data. Note picker reads note titles/metadata. Note content reads through MCP require separate opt-in.
- **Clipboard:** read only when you paste; write only when you copy. Desktop PNG/SVG uses Electron's clipboard API.
- **Network:** core editing has no remote service. Optional MCP opens an authenticated listener on `127.0.0.1` with a fresh owner token. Browser Origin requests are rejected. The stdio adapter calls only that local listener. The Ko-fi button opens its external website only on click.
- **Filesystem:** the plugin uses Obsidian secret storage for pairing and the vault adapter for signed discovery metadata. Only the standalone Node MCP adapter reads the configured discovery path directly. Board file operations use Obsidian's Vault/FileManager APIs.
- **Recovery:** failed-save snapshots contain board source in plugin `data.json`; treat it as private vault data and include it in your own backup policy.
- **No telemetry, advertisements, automatic updates or dependency installation at runtime.** Obsidian manages plugin updates; developers install build/MCP dependencies deliberately.
- **Free:** no accounts or payments required for core functionality. Ko-fi donations are optional and do not unlock features.

A local authenticated API is not a sandbox against malicious local software with access to your vault/credential. Other Obsidian plugins run with similar local privileges. Never share or commit `bridge.json`, private boards or recovery data. [Security policy](SECURITY.md).

## Develop and verify

Use Node **22.23.1** and npm **10.9.8** (see `.nvmrc` and `packageManager`).

```sh
npm ci --ignore-scripts
npm run check
npx playwright install chromium
npm run test:ui
npm run verify:reproducible
```

`check` runs the official Obsidian ESLint recommended configuration over plugin source and package metadata, formatting, domain/workflow tests, architecture checks and the build. Node-only tools and browser fixtures use separate lint scopes because they are not mobile/plugin code. No production rules are selectively disabled to improve scan results.

`verify:reproducible` installs and builds in two separate temporary directories and compares release bytes. CI repeats the check. Release workflows pin GitHub Actions by commit and generate GitHub build attestations and SHA-256 checksums. Build-time license discovery retains bundled dependency notices. Fresh dependency scans are CI gates; an audit reports known advisories, not proof of absence of vulnerabilities.

Live MCP tests require your own test vault and explicit `ATLASWEAVE_BRIDGE_FILE`. They create a unique separate test board. `ATLASWEAVE_TEST_NOTE` optionally exercises note targets when note reading is enabled. Never point integration tests at valuable user boards.

Read [ARCHITECTURE.md](ARCHITECTURE.md), [CONTRIBUTING.md](CONTRIBUTING.md) and [release readiness](docs/RELEASE_READINESS.md). A preview scan/approval from Obsidian remains an external review, not something local tests can certify.

## Sustainable support

Core editing, recovery, export and local MCP remain free. AtlasWeave settings link to optional Ko-fi support. No payment unlocks features. [Funding research and future options](docs/SUSTAINABILITY.md).

## Credits and license

MIT © 2026 Prasanjit Sahoo. Mermaid, DOMPurify and the MCP SDK retain their upstream licenses; the build embeds third-party license notices in `main.js` and generates [a readable copy](THIRD_PARTY_NOTICES.txt).

### Writing details

Type `[[` in a shape to search vault notes. Use `#` for headings, `#^` for blocks, or `|` for display text. The popup also offers those controls. Select an existing block ID, or choose an ordinary paragraph to add an ID to its note. Type `[[@` to link to another shape on the current board. Use `[label](https://example.com)` or Command/Ctrl+K for a web link. Move the caret into a link to edit its full source, then move away to see its display text. A corner icon marks shapes that contain links.


The counter is a **soft target**, off by default, configured in More or AtlasWeave settings. It counts visible Unicode grapheme characters, including spaces and line breaks, while excluding Markdown markers and hidden link destinations; it is not Twitter's weighted URL counting algorithm. No truncation or payment gate is applied.

The editor displays supported formatting live on the shape, with no separate white text field. Frame titles edit at their header text. Markdown is retained in the Mermaid label source. A small link-target popover changes destinations without exposing Markdown syntax. This is a focused rich editor, rather than Obsidian's full Markdown editor. Embedded images, callouts, tables and plugin-provided Markdown extensions are not promised. Use Shift+Enter for an ordinary new line; Enter continues a list, an empty list item ends it, and Enter or Command/Ctrl+Enter commits, as does clicking away. Escape cancels the current edit. Alignment applies to selected source paragraphs and may differ between paragraphs; ordinary justify leaves the final wrapped line ragged.

App/window blur leaves the current field open. Navigating away from a Board saves and caches its active draft/cursor for restoration within that running Obsidian session. This session cache is not a cross-device or crash-recovery history. Version 5 layout comments persist paragraph alignment; older Board versions safely treat those files as source-only rather than silently deleting alignment metadata.

Grid dots use fixed world-space levels at 20, 100 and 500 units. Their origin stays attached to the board during pan and zoom. Fine marks fade from use when too dense; snapping remains at 20 units. Existing off-grid positions and manually chosen dimensions are preserved rather than silently changing your layout.

Connector edits show **teal** alignment guides, distinct from red shape guides. Midpoints and quarter-points use magnets no larger than four screen pixels (and smaller on short edges). A small teal marker shows an exact snap. Other attachment positions stay adjustable; hold Alt to bypass guides, magnets and grid snapping. Empty frame backgrounds are not connector targets.

In Obsidian, shape, frame-title and connector labels render inline math (`$\Delta P$`) and display math (`$$\frac{\Delta P}{R}$$`) with the built-in MathJax engine. Edit the TeX directly in place; commit to see the rendered equation. Formula source stays in Mermaid. Escape currency signs (`\$`) or use code spans for literal dollar expressions. The standalone browser demo retains formula source when Obsidian's renderer is unavailable. Supported LaTeX follows the host's MathJax configuration, rather than a complete LaTeX document compiler.

macOS text replacements work with native typing (for example, `del.` followed by a space). Obsidian's **Edit → Substitutions → Text Replacement** must be enabled. The plugin preserves the operating system's editing context rather than maintaining a second replacement dictionary.

### Interactive architecture map

Run `npm run floorplan` to generate a local map of AtlasWeave's modules and workflows, or `npm run floorplan:open` to refresh and open it. See [the Floorplan guide](docs/floorplan/README.md) for setup and maintenance.
