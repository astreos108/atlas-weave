# Changelog

## Unreleased: draw with an assistant, live

- An assistant connected through the MCP bridge now draws on the open board while you use it. Each step appears at once. Your selection, view, open text editor and undo history stay as they are.
- You and the assistant can edit at the same time. Changes to different things are merged. The assistant cannot change text you are typing, and an edit to something you just changed is refused.
- One undo takes back one assistant step.
- New shapes go to free space beside the shape they connect to, so the assistant does not need to calculate positions.
- The view follows a new drawing until you use the board, pan or zoom. Select Fit diagram to follow it again.
- New tool `board_wait_for_change` lets the assistant see what you do next.

## Unreleased: a first-use guide

- New users get a short guide on their first board: add a shape, move it, change its text and connect a new idea. Each step is checked off when you do it. Progress is kept between boards, and the guide does not come back after you finish or skip it.
- Open the guide again from More board options, or with the "Show the board guide" command.
- The "Drag shapes to move" tip no longer pops up each time the pointer rests on the board.

## Unreleased: fixes from the Obsidian check

- The handles and toolbar of a selected card go back to the card when you leave a presentation.
- Opening the color palette closes the menu that was open, so they no longer overlap.
- The plus buttons of a card no longer show on top of the minimap.
- The zoom controls sit above the status bar of Obsidian, which covered their corner.

## Unreleased: minimap

- A map of the board opens above the zoom controls when the board is larger than the view, and folds away when it fits. The part you are looking at is bright and outlined; the rest is dimmed.
- Click the map to go somewhere, or drag the outline to look around. Selected shapes are outlined on the map too.

## Unreleased: softer toolbars

- Every toolbar and menu has one look: a soft raised bar, sunken groups and a raised button for what is active or under the pointer. It follows the light, dark and color themes.
- Resting on a tool shows its name and shortcut right away, with the keys of your computer. The text tools now show theirs too.
- Related tools sit together, with dividers between groups.
- Shape type, text sizing, connector direction, routing and label width are symbols instead of words. Their tips say what each one does.

## Unreleased: less manual routing

- Clicking anywhere in a card you are editing keeps you editing and moves the caret.
- Double-clicking a tight gap or right beside a line no longer adds a card. Neither does letting go of a new line right beside the card it came from.
- Imported Mermaid shows its line breaks and all of its text, in cards of one width.
- Opened and imported Mermaid files get automatic connectors too, not only pasted ones.
- Separate connectors keep apart instead of running on top of each other.
- Automatic connectors take shorter routes, go around cards, share stems when they branch or join, and hop once at every crossing. The preview has the same bends as the result.
- A label you move stays with its part of the line when the line reroutes.
- Spacing guides find equal gaps in wide rows and show the distances.
- Same width and Same size in the Arrange menu.
- Shortcuts are printed on the tools.

## Unreleased: clear toolbars

- Selection, text and color toolbars no longer cover neighboring cards, frame titles or connection labels. They take the closest free spot, and stay put while you pan.
- Quick zoom steps with a card selected no longer leave its toolbar on top of other cards.
- When cards fill the whole view, the toolbar moves to the top or bottom edge so the cards beside your selection stay visible.

## 0.14.0 — Keyboard and editor workflow

- Place a card and type at once. Creating a card and its first text is one undo.
- Repeat Cmd+D to continue a row or column at the spacing you set. Hover Duplicate to preview it.
- Release near a card to connect to it. New cards stay in their frame and match the preview.
- Insert an idea into a connection, tidy a branch, or split a card into one thought each.
- Turn floating labels into connectable shapes in place.
- Straighter connectors, shared stems for simple branches, readable tips on short links and labels that edit where you double-click.
- Choose whether a box grows, stays fixed or fits its text. Scrub or type text sizes, for one shape or many.
- Frame titles sit above the frame. Option-resize holds the center.
- Finer zoom, and each board reopens where you left it on this device.
- Undo and redo name and select what changed.
- White and unfilled shapes keep their color when pasted.
- Shortcuts for table (B), code (K) and LaTeX (M); arrows, Tab and Shift+Enter build a map without the pointer.

## AtlasWeave 0.12.0

- Paste fenced Mermaid flowcharts with dotted connectors and inline frame members as editable diagrams.
- Duplicate selections with Cmd+D or Ctrl+D. Drag a dot to connect, or use the plus to preview and add a branch.
- Pick horizontal and vertical alignment in one menu. Click outside to save text.
- Set System, Light or Dark and separate backgrounds in Settings → AtlasWeave.
- Tint tables and edit wrapped code with language labels, indentation and copy controls.
- MCP users configuring the bridge by environment variable should use ATLASWEAVE_BRIDGE_FILE. The --bridge-file flag is unchanged.

## Unreleased — native input and equations

- Preserve native editing state for macOS text substitutions and composition.
- Render inline/display LaTeX in shape, frame-title and connector labels using Obsidian MathJax, retaining editable TeX in Mermaid.
- Preserve equations in PNG/SVG exports and avoid repeated rendering while moving shapes.

## 0.9.2 — clearer pan icon

- Redrew the hand icon with balanced open-palm proportions and consistent toolbar styling.

## 0.9.1 — AtlasWeave

- Renamed the product to AtlasWeave and introduced its visual learning and thinking positioning.
- Acknowledged inspiration from visual tools including Whimsical, Miro, and others, with an explicit independent-project statement.
- Preserved existing plugin, view, storage, and MCP configuration identifiers for upgrade compatibility.
- Renamed the public repository and protected main with required pull requests, CI, and resolved conversations; force pushes/deletion are blocked with no bypass actors.

## 0.9.0 — live writing and connector guides

- Replaced the white Markdown field with a transparent, live rich editor inside the shape. Formatting and links render while editing; Mermaid retains Markdown source.
- Made frame-title editing local to the title area and kept per-paragraph alignment live.
- Added a small link-target editor, sanitized plain-text paste, selection restoration, IME handling and editor-local undo.
- Verified auto-fit changes both width and height without moving neighboring shapes.
- Added teal connector route/label guides and small midpoint/quarter-point attachment magnets, independent from grid rounding. Alt bypasses guides and magnets.
- Count visible characters in the optional writing counter.

## 0.8.0 — writing and stable grid levels

- Added an optional grapheme character counter with an adjustable soft target; it never blocks typing.
- Made the inline editor fill its shape, with expandable overflow and bounded labels that retain their complete Mermaid text.
- Added inline bold, italic, highlight, code, wiki links and web links, consistent numbered/bullet lists, selection wrapping, and text undo/redo.
- Added left/center/right/justify alignment per source paragraph, saved in version 5 metadata.
- Double-click selected borders or handles to fit a shape to its text. Empty frame interiors create a new member; only the header edits the frame title.
- Kept editing sessions open on blur and restored drafts/cursor selections when navigating away and back within the same Obsidian session.
- Replaced changing grid strides with fixed 20/100/500-unit levels sharing one world origin.

## 0.7.0 — first public release

- Added hex paper colors with Ivory/Ice/Sage shortcuts, zoom-scaled dots and task-appropriate skill color guidance. Simplified border resizing, stabilized detours against unrelated shapes and kept connector labels above crossing lines.
- Gave More actions distinct icons and added a quiet optional Ko-fi support action.
- Introduced durable frames, membership-aware movement, side resizing and align/distribute controls.
- Added editable import of basic non-nested subgraphs, automatic connector port/lane separation, endpoint gaps and crossing hops.
- Flattened SVG projection coordinates to keep left quick-add and existing geometry stable.
- Made external MCP and note reads opt-in; added native searchable settings and optional Ko-fi support.
- Fixed failed-flush/conflict handling, guarded in-memory external writes and added separate-file draft recovery.
- Scoped plugin CSS, sanitized generated markup and upgraded vulnerable dependencies.
- Added public architecture/security/contributing documentation, portable tests, official lint, reproducibility checks and attested CI releases.

## Local prototypes before public release

These were local development iterations, not historical public GitHub releases:

- 0.6: smoother movement, grid phase fix, guides, direct paste, PNG/SVG clipboard, floating rename and offscreen recovery.
- 0.5: adjustable/reconnectable connectors, native note targets, external MCP and mapping skill.
- 0.4: resize, multi-selection, connector styling, orthogonal routing and paste import.
- 0.3: direct editing/connecting, compact contextual controls and themes.
- 0.2: free positioning and native `.board` files.
- 0.1: local Mermaid board prototype and public-page interface research.
