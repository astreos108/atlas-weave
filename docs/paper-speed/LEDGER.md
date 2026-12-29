# Paper-speed ledger

Base: `origin/main` at `6130060`. The unfinished patch was recovered from a
worktree based on `5a3a859` and applied cleanly.

Each row has at least one case in `tests/paper-speed.mjs` (same number). “On main”
is what that case observed before any fix. “Recovered patch” is the same case on
the unfinished patch, before this work. Where a control did not exist, the case
fails because the feature was missing. “Browser” means automated Chrome with the
real editor. **No row has been confirmed inside Obsidian yet**; see [QA](QA.md).

| | # | Issue | On main | Recovered patch | Cause | Change | Status |
|---|---|---|---|---|---|---|---|
| P0 | 1 | New card accepts typing at once | Text typed after placing a card went to the canvas; the card stayed “A new thought” and letters armed tools | Fails | Only labels and content cards opened an editor; the canvas took focus back | Every new shape opens its editor; the placing press cannot steal focus; create plus first text is one undo | Verified fixed (browser); real macOS IME and text substitution need the device test |
| P0 | 2 | Pan and drag continue and end reliably | Panning across handles worked. A release outside the window left the card following the pointer | Pan ok, lost release fails | Moves were applied with no button held | A move with no button held finishes the drag at its last real position | Verified fixed (browser) |
| P0 | 3 | One stationary copy per Cmd+D | A press during or after a drag was lost (3 cards, not 4). Resize from click jitter did not reproduce | Ok | Focus fell to the page when the board redrew; a live drag was not settled | Focus stays on the board after redraws; a drag settles before duplicating; resize needs 3 px of travel | Verified fixed (browser) |
| P0 | 4 | One click picks small items | Clicking a small label in a frame selected the frame; grips covered small cards | Fails | Hit area was the drawn glyphs; resize grips had fixed size over the body | Screen-space tolerance favours labels and small cards; grips and ports lean outward | Verified fixed (browser) |
| P0 | 5 | Repeat duplication | The second copy jumped back to the first direction, not the taught offset; no preview | Fails | Direction was stored once and never relearned or reset | Offset is learned from where the last copy ended; reset per selection; ghost uses the same plan as the edit | Verified fixed (browser) |
| P0 | 6 | Labels become shapes in place | No way to convert or connect a floating label | Fails | Missing feature | Convert from the shape menu or by connecting; id, text, link, format and centre stay; one undo | Verified fixed (browser) |
| P0 | 7 | Frame exactly the selection | Partly overlapping neighbour stayed out, as it should | Not run separately | Not reproduced on main. An earlier version of this test was wrong and is corrected | Kept as a regression test; members are outlined while the frame is selected | Not reproduced on main |
| P0 | 8 | Connecting never makes a third card | Releasing just short of a card made a new one; new cards ignored the frame | Fails | Exact hit test; placement ignored frames | 28 px receiving magnet; new cards stay in the frame, repeat the row gap and match the preview | Verified fixed (browser) |
| P0 | 9 | Direct route for facing sides | A 30 px offset produced an S bend. The snapped port did show on main | Route fails, port ok | Ports were pinned to centres | A free port slides so one straight line fits; the target port is always marked | Verified fixed (browser) |
| P1 | 10 | White paste stays white | White and unfilled shapes became purple | Fails | Only 6-digit hex was understood; everything else fell back to purple | Reads short hex, names, rgb and transparent; unfilled means white | Verified fixed (browser) |
| P1 | 11 | Viewport restored per board | Reopening refitted the board (1.44 became 1.2) | Ok in memory | Not stored | Stored per board in Obsidian's local storage on this device, never in the file | Verified fixed (browser); restart of Obsidian needs the device test |
| P1 | 12 | Fine zoom at the pointer | One wheel notch zoomed 2.5×; zooming closed the editor | Fails (1.27×) | Uncapped delta; zoom committed text | Each event is capped near 1.1×; the editor moves with the view | Verified fixed (browser); trackpad feel needs the device test |
| P1 | 13 | Fixed, fit and grow text | No choice existed | Fails | Missing feature | Text sizing menu; overflow shows an ellipsis on the last visible line and keeps the full text | Verified fixed (browser) |
| P1 | 14 | Align to visible text | Snapped 4.5 px away from the visible edge | Fails | Used the label's padded box | Uses first cap line to last baseline and real line widths | Verified fixed (browser) |
| P1 | 15 | Equal-gap guides | Only one gap marker, at a stale height | Ok | Marker drawn before the other axis settled | Both gaps are drawn on the final line | Verified fixed (browser) |
| P1 | 16 | Nearby peers first | Passed on main | Ok | Not reproduced on main | Ranking is now explicit: same frame, near, smallest move; regression tests added | Not reproduced on main |
| P1 | 17 | All matches shown | Only one of several matching peers was marked | Ok | Recovered patch already fixed it | Kept and tested | Verified fixed (browser) |
| P1 | 18 | Bulk size and alignment | No bulk controls | Fails (sizes outside 10–48 were lost) | Missing feature; patch allowed sizes the file rejects | One undoable change; shows Mixed; clamps to what the file accepts | Verified fixed (browser) |
| P1 | 19 | Undo says what changed | After a drag Cmd+Z did nothing | Fails | Focus lost on redraw; selection cleared | Focus kept; status says “Undid: moved …” and the changed item is selected | Verified fixed (browser) |
| P1 | 20 | Frame depth and Option-resize | Option-resize drifted 40 px and had no guides; nesting looked flat | Fails | Mirroring was applied after snapping; snapping was off with Option | Centre holds, edges snap; Cmd or Ctrl bypasses; deeper frames are tinted more | Verified fixed (browser) |
| P1 | 21 | Labels move freely | Label landed 8 px from the pointer | Ok | Grid and magnets applied to labels | No snapping for labels; placement is saved | Verified fixed (browser) |
| P1 | 22 | Frame title clearance and nesting | Title sat inside the box over members | Fails | Title drawn inside | Exterior title with its own space and hit area; nesting decision in ADR 0003 | Verified fixed (browser) |
| P1 | 23 | Insert into a connection | Not possible | Fails | Missing feature | Toolbar action, or drop an unconnected card on the line; preview shows moved cards; bystanders are pushed; one undo | Verified fixed (browser) |
| P1 | 24 | Clean fan-out | Three connectors left from three ports | Fails | Every line got its own port | Plain same-style branches share a stem; labelled, coloured, two-way or hand-placed lines do not | Verified fixed (browser) |
| P1 | 25 | Edit a connector label in place | Double-click did nothing | Fails | The first press redrew the label, so the browser never reported a double-click | No redraw on a plain press; caret at the pointer; handles avoid the label | Verified fixed (browser) |
| P1 | 26 | Short two-way links | 14 px tips on a 12 px run | Fails | Tip size ignored the inset | Tips scale to the run, 5 px at least | Verified fixed (browser) |
| P1 | 27 | Frame border targets | No ports on frames | Fails | Ports excluded frames | Ports show on border hover; the interior belongs to members | Verified fixed (browser) |
| P1 | 28 | Quiet bend handles | All handles always visible | Fails | No proximity rule | Only the nearest or focused handle shows | Verified fixed (browser) |
| P2 | 29 | One list picker | Separate button and dropdown | Fails | Split controls | One menu with drawn previews, a selected state and arrow keys | Verified fixed (browser) |
| P2 | 30 | Scrub or type a size | Dropdown only | Fails | Missing feature | Drag sideways or type; one drag is one undo | Verified fixed (browser) |
| P2 | 31 | Compact contextual controls | Presentation order showed on every card | Fails | Wrong context | Order moved to the presenter bar; toolbars are shorter | Verified fixed (browser): `tests/toolbar-overlap.mjs`; when cards fill the view, an edge card can still be covered |
| P2 | 32 | Compact exterior frame title | Title inside; counter shown | Fails | As 22 | Left-aligned above the box, no counter | Verified fixed (browser) |
| P2 | 33 | One thought per card | Not available | Fails | Missing feature | Optional split action, only when a card holds several paragraphs | Verified fixed (browser) |
| P2 | 34 | Icon alignment menu | Text dropdown | Fails | Text-only control | Eight labelled icons with tooltips and keys | Verified fixed (browser) |
| P2 | 35 | Click away to finish | Double-click after editing made a stray card | Fails | The finishing press counted as half of a double-click | That press only finishes the edit; the checkmark button is gone | Verified fixed (browser) |
| P2 | 36 | Shape shortcuts | No keys for table, code or LaTeX | Fails | Missing feature | B, K and M, shown in tooltips; inactive while typing | Verified fixed (browser) |
| P2 | 37 | Italic and highlight icons | Odd glyph and unclear marker | Fails | Glyphs | Serif italic I and a redrawn highlighter | Verified fixed (browser) |

Totals: 35 verified fixed in the browser, 0 partially fixed,
2 not reproduced on main, 0 reproduced and outstanding.

## The six-box task

`tests/paper-speed-task.mjs` builds the Harness Engineering diagram with real
pointer and key events, repairs what goes wrong, and counts the repairs.

| | Main | This branch |
|---|---|---|
| Lost keystrokes | 11 | 0 |
| Unintended objects | 4 (2 could not be removed by the script) | 0 |
| Focus corrections | 4 | 0 |
| Retries | 20 | 0 |
| Manual alignment moves | 1 | 0 |
| Clicks / drags / shortcut keys | 36 / 11 / 30 | 12 / 4 / 7 |

These are scripted counts, not human times. On main the script never fully
recovered, so its totals include repeated cleanup attempts. No claim about being
faster than paper is supported until a person is timed doing both.

## Checks

Clean `npm ci`, then `npm run check` (79 unit tests), `npm run test:ui` (the 13
existing suites plus 2 new), `npm run verify:reproducible` and `npm audit` all
exited 0. `main.js` is 1,038,910 bytes, under the 5 MB sync limit. The live MCP
test was not run, because no scratch bridge is configured.

## Corrections from the recordings

Two later recordings showed that some rows above were too narrow. Row 15 missed
equal gaps in wide rows, row 24 left labelled branches without a stem, row 35
covered clicking outside but not a card's own padding, and row 37 left a yellow
line under Highlight. See [RECORDINGS](RECORDINGS.md).

## Known limits

- Native Obsidian, real IME, trackpad feel and restart behaviour are untested.
- Fan-out stems are drawn, not saved; other Mermaid viewers route their own way.
- Older plugin versions ignore the new text sizing choice and treat it as grow.
