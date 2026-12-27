# Findings from two screen recordings

Base: 0.14.1 (`ff6103b`). Each row has at least one case in
`tests/recording-findings.mjs` with the same number. "On 0.14.1" is what that
case observed on the released code. All boards in the tests are synthetic.
"Browser" means automated Chrome with the real editor.

**Inside Obsidian** (synthetic test vault, looked at only): row 1 drawing, row 2,
row 3, a labelled stem (row 10) and row 16 look right. That check also showed that
a Mermaid file that is opened, not pasted, still drew straight lines through
cards; it now routes like a paste. Clicking, typing and dragging are not yet
checked in Obsidian.

| # | Finding | On 0.14.1 | Change | Status |
|---|---|---|---|---|
| 1 | Imported Mermaid is hard to follow | A line ran behind a card | Sides are chosen for the whole board; short lines route first and long return paths go around them; a crossing counts as extra length | Fixed (browser). Long return paths still cross other lines where the arrangement needs it |
| 2 | `<br/>` shown as text | 54 on the test plan | `<br>`, `<br/>` and `<br />` become line breaks, also in connector labels; code stays literal | Fixed (browser) |
| 3 | Labels cut off | 29 cards on the test plan | Imported cards are sized for their text first, then arranged | Fixed (browser) |
| 4 | Selecting takes a second try | A selection box was dropped when the window or pointer was lost; a plain selection box worked | The box keeps what it covered; Escape still cancels | Reproduced one cause and fixed it. Whether it is the cause seen in the recording is not proven |
| 5 | Clicking in text ends editing | A press in a card's padding counted as clicking away | The whole card belongs to its editor; the press moves the caret | Fixed (browser) |
| 6 | Stray "A new thought" cards | A double-click in a tight gap or next to a line made a card | It adds nothing without room, and says so | Fixed (browser) |
| 7 | Detours and kinks | The simple offset case was already straight | Shortest right-angled route with a cost per bend; ports slide to remove small kinks | Improved; the recorded kinks were not recreated one by one |
| 8 | Route changes after release | The comparison case could not run there, so there is no baseline | The preview is planned with the whole board, like the final line | Preview and result have the same bends (browser) |
| 9 | In and out hard to tell apart | Arrow in and line out nearly touched | Directions prefer different sides, or wider spacing on one side | Fixed (browser) |
| 10 | Shared lines inconsistent | Labelled branches and joining lines did not share a stem | Both share one; labels sit on the branches | Fixed (browser) |
| 11 | Hops inconsistent | A crossing had no hop in one drawing order | One hop per crossing, whichever line came first | Fixed (browser) |
| 12 | Labels drift from their line | Position was relative to the middle of the route | Saved as a place along the line (`labelAt`); a thin thread shows when it is moved away | Fixed (browser). Old boards keep the old reference until the label is moved |
| 13 | Spacing guides miss equal gaps | A wide row gave no equal gap | The resulting gap decides; both distances are shown, equal or not | Fixed (browser) |
| 14 | Sizing creates layout work | No control | Same width and Same size in Arrange; fitting stops at 320 wide and grows down | Fixed (browser) |
| 15 | Automatic changes unclear | Silent | The status line says how many other lines rerouted after a move or resize | Fixed (browser) for reroutes only |
| 16 | Shortcuts not visible | Tooltips only | The key is printed on each tool that has one | Fixed (browser) |
| 17 | Line under Highlight | 3 px yellow border | Removed, also from the icon | Fixed (browser) |

## Known limits

- Boards already saved keep their card sizes and positions. Automatic lines on
  them may take different routes than before; chosen sides, ports and bends do not.
- Stems, sides and hops are drawn, not saved. Other Mermaid viewers route their own way.
- Clicks, drags and trackpad feel in Obsidian are untested for these changes.
