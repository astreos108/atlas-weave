---
name: atlasweaver
description: Create and edit Mermaid idea maps in the user's AtlasWeave board tool using the AtlasWeave MCP bridge. Use for brainstorming, study/concept/mechanism maps, decision trees, project maps, comparisons, selected-branch expansion, and source-grounded maps linked to vault notes. Not for generic Obsidian note formatting.
---
# AtlasWeaver

Use the configured AtlasWeave MCP tools to create and revise local `.board` files. The assistant performs the thinking; Board is a local visual editor, with no embedded model client or provider API keys.

Read `board_get_capabilities` at the start of a mapping task. It defines current model fields, map patterns, and editable versus source-only diagram types. If tools are not available in this chat, use the project's tested `mcp/call.mjs` helper against the same MCP server. Do not treat filesystem writes as proof that a live board was updated.

## Choose a useful map

- Brainstorming: radial or tree, short topic labels, a few meaningful categories before detail.
- Learning/medical mechanisms: concept or mechanism, explicit relationship labels, causes/intermediates/effects, and source links. Do not imply a generated medical relationship is established evidence.
- Differential or decision work: decision tree with labeled criteria and outcomes. Preserve uncertainty and missing evidence.
- Project planning: goals, deliverables, dependencies and next actions; link details/tasks to existing notes instead of duplicating a task engine.
- Comparisons: alternatives against consistent criteria, with tradeoffs made visible.
- Timelines, sequence interactions, class/state/entity diagrams: use the corresponding native Mermaid source when the request needs it. These render in Board but can be source-only. Do not promise drag editing for unsupported syntax.

Prefer an editable flowchart arranged as a mind map when the user wants free layout, resizing, manually routed connectors, or direct editing. A Mermaid `mindmap` is a different source-only diagram type; use it when specifically requested or when its natural hierarchy is sufficient.

## Ground and build

Search relevant note titles with `board_search_notes`; read only needed source excerpts with `board_read_note`. Get actual headings/block IDs with `board_note_targets` before storing specific links. User-provided links can be used directly. Do not invent note names, citations or block identifiers.

Create with `board_create`, using a structured map for a simple hierarchy or Mermaid source for richer cross-links/diagram types. Keep labels concise; deeper explanation belongs in linked notes. Color should communicate branch/category/meaning, not decorate every node differently. Avoid crowding; split a large map into linked boards when necessary.

For an existing board, read it first and use the returned `revision` in every write. `board_apply` performs semantic edits; `board_expand_branch` appends a bounded branch. If the user says “expand this,” inspect `board_read.selection` for a single selected node; use the explicit node when supplied. Preserve unrelated branches, manual waypoints, label positions, colors and links. Re-read on a revision conflict and reassess; do not retry stale writes blindly. Use `board_replace_source` only for a requested whole-map transformation.

After writing, read the board back, check node/edge counts and the intended relationships, and open it with `board_open` when useful. Report the board path and any meaningful source-only limitation. The MCP bridge must not be represented as live-tested unless a real call succeeds.

## Draw live with the person

Use this when the person wants to watch the map grow or work on it with you.

1. Create the board (`source: "flowchart LR"` makes an empty one) or call `board_open`, so they can see it.
2. Send many small `board_apply` calls with `brief: true`: one idea or one small group with its connections in each call. Start with the main idea, then its branches, then details. Do not prepare the whole map and send it at once.
3. Leave out `position` and `size`. AtlasWeave puts new shapes in free space beside what they connect to. Add shapes and connections before `create_frame` in the same call.
4. Use the `revision` from each result in the next call. If the result has `mergedWith`, the person changed something meanwhile: read it and take it into account.
5. If a call says the person is typing there or in the middle of a change, work on another part and come back.
6. When it is their turn, call `board_wait_for_change`, then respond to what they did. Never undo or restyle their changes unless they ask.

If the result lists `overlaps`, move your own new shapes, not theirs.

## Implementation reference

Read [bridge-and-storage.md](references/bridge-and-storage.md) only for setup, command-line fallback, exact storage details, or diagnosing bridge availability. Runtime capabilities and tool schemas are the authoritative field reference.

## Avoid the failures seen in large maps

- Every semantic operation needs `type`. Use the schema's supported operation variants and preserve `expectedRevision`. On conflict, re-read the actual board and reassess before saving.
- Use `create_frame` for genuine containers. Arrange members or whole frames deliberately; never select a frame and its members together for an arrangement operation. Spatial header bands are not containers.
- Separate independent relationships. Use distinct attachment ratios, staggered waypoints, generous gutters and short labels. Automatic spacing and crossing hops help readability, but do not imply merged lines are a shared causal chain. Preserve user-authored manual routes; inspect crowded areas rather than trusting node/edge counts.
- Run a visual inspection after writing when a browser/native inspection surface is available. Check at a readable zoom: labels, arrow direction, crossing ambiguity, lanes, whitespace, frame membership and whether all intended areas can be reached. If no screenshot inspection occurred, say so explicitly; do not claim visual usability was verified.
- Learning maps should follow prerequisites and mechanisms when that is the requested organizing principle. Preserve major requested content areas and distinguish causal, associative and hierarchical links. Do not add quiz labels unless requested. Never claim exhaustive exam coverage from a concept map; practical image/specimen work requires its own sources and activities.
- Correct the meaning before polishing the layout. Verify technical terms and relationship direction from the supplied sources; flag uncertain relationships. The earlier EDPVR terminology correction is a reason to verify context, not a universal rule to reuse a particular medical explanation.

## Color deliberately

Use only the saved swatches exposed by `board_get_capabilities.palette`. Choose a shape fill and stroke as a pair and a connector color from the connector swatches. Use colors sparingly to distinguish roles and relationships. Preserve existing user-selected colors. Theme variants are rendered by AtlasWeave.

If the bridge does not expose a palette yet, use these built-in shape fill/stroke pairs: white `#ffffff/#cbd5e1`, violet `#ede9fe/#a78bfa`, mint `#d1fae5/#6ee7b7`, amber `#fef3c7/#fbbf24`, rose `#ffe4e6/#fda4af`, and blue `#dbeafe/#93c5fd`. Built-in connector swatches are `#9b96aa`, `#8b5cf6`, `#3b82f6`, `#10b981`, `#f59e0b`, and `#ef4444`. Use labels, grouping, and route separation alongside color.

Use one-way connectors for directional relationships. For a reciprocal relationship on a bridge that exposes the `bidirectional` edge field, set it to `true`. Mermaid represents a two-way connector with `<-->`.

## Readable layout clearance

Reserve dedicated connector gutters between groups; measure wrapped label bounds, not just node centers. Leave enough space for the entire connector phrase plus padding between boxes. Route cross-group relationships outside frames with separate lanes; place labels beside their own routes, clear of nodes, frame titles and other labels. A frame must own its explicit members and leave header padding. Inspect a representative dense section at a readable zoom, then the overall map. Fix collisions by spacing/routing before reducing font size. Preserve all concepts and relationship text during a layout-only cleanup; save a recoverable pre-edit copy and use revision-guarded edits.

## Concise, formatted labels

When requested, use short labels and a personal character target as a writing aid, never an automatic truncation rule. The optional counter is a soft UI preference. Preserve Markdown `**bold**`, `*italic*`, `==highlight==`, `[[Note|alias]]` and `[label](https://...)` in label source. Use consistent numbering for lists. `textAlign` is a node default; `textAlignments` is an array of left/center/right/justify values per source paragraph. Keep important text visible by fitting or resizing the shape before reducing text size. An overflow ellipsis indicates retained source, not removed content.

The UI now renders supported label formatting live in place. MCP still edits Markdown label source and paragraph alignment fields. Connector guides/magnets are transient projections; preserve committed attachment ratios and routes. Tiny midpoint snaps should not be substituted for deliberate lane separation in dense maps.
