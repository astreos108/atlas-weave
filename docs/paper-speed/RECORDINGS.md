# Findings from two screen recordings

Base: 0.14.1 (`ff6103b`). Each row has at least one case in
`tests/recording-findings.mjs` with the same number. "On 0.14.1" is what that
case observed on the released code. All boards in the tests are synthetic.
"Browser" means automated Chrome with the real editor.

**Inside Obsidian** (synthetic test vault, before and after the second pass was merged in): row 1 drawing, rows 2, 3 and 16 and a labelled stem (row 10) look right
(first pass). With real clicks and drags on the first pass, these worked: typing on
after a click in a card's padding (row 5), a double-click beside a line adding
nothing (row 6), the 190 / 190 equal gap (row 13), a new line around a card with
the same path before and after release (rows 7 and 8), and a moved label that
followed its line (row 12). On the combined build: a line let go beside its own card
added nothing, and the selection toolbar stayed off other cards through quick zoom
steps. The 34-card import, looked at only, had shared stems and no line through a
card; long return paths still cross other lines. One click on a card right after a reload selected nothing; four later first
clicks worked, so that is open under row 4.

| #   | Finding                            | On 0.14.1                                                                                     | Change                                                                                                                                | Status                                                                                         |
| --- | ---------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | Imported Mermaid is hard to follow | A line ran behind a card                                                                      | Sides are chosen for the whole board; short lines route first and long return paths go around them; a crossing counts as extra length | Fixed (browser). Long return paths still cross other lines where the arrangement needs it      |
| 2   | `<br/>` shown as text              | 54 on the test plan                                                                           | `<br>`, `<br/>` and `<br />` become line breaks, also in connector labels; code stays literal                                         | Fixed (browser)                                                                                |
| 3   | Labels cut off                     | 29 cards on the test plan                                                                     | Imported cards are sized for their text first, then arranged                                                                          | Fixed (browser)                                                                                |
| 4   | Selecting takes a second try       | A selection box was dropped when the window or pointer was lost; a plain selection box worked | The box keeps what it covered; Escape still cancels                                                                                   | Reproduced one cause and fixed it. Whether it is the cause seen in the recording is not proven |
| 5   | Clicking in text ends editing      | A press in a card's padding counted as clicking away                                          | The whole card belongs to its editor; the press moves the caret                                                                       | Fixed (browser)                                                                                |
| 6   | Stray "A new thought" cards        | A double-click in a tight gap or next to a line made a card                                   | It adds nothing without room, and says so                                                                                             | Fixed (browser)                                                                                |
| 7   | Detours and kinks                  | The simple offset case was already straight                                                   | Shortest right-angled route with a cost per bend; ports slide to remove small kinks                                                   | Improved; the recorded kinks were not recreated one by one                                     |
| 8   | Route changes after release        | The comparison case could not run there, so there is no baseline                              | The preview is planned with the whole board, like the final line                                                                      | Preview and result have the same bends (browser)                                               |
| 9   | In and out hard to tell apart      | Arrow in and line out nearly touched                                                          | Directions prefer different sides, or wider spacing on one side                                                                       | Fixed (browser)                                                                                |
| 10  | Shared lines inconsistent          | Labelled branches and joining lines did not share a stem                                      | Both share one; labels sit on the branches                                                                                            | Fixed (browser)                                                                                |
| 11  | Hops inconsistent                  | A crossing had no hop in one drawing order                                                    | One hop per crossing, whichever line came first                                                                                       | Fixed (browser)                                                                                |
| 12  | Labels drift from their line       | Position was relative to the middle of the route                                              | Saved as a place along the line (`labelAt`); a thin thread shows when it is moved away                                                | Fixed (browser). Old boards keep the old reference until the label is moved                    |
| 13  | Spacing guides miss equal gaps     | A wide row gave no equal gap                                                                  | The resulting gap decides; both distances are shown, equal or not                                                                     | Fixed (browser)                                                                                |
| 14  | Sizing creates layout work         | No control                                                                                    | Same width and Same size in Arrange; fitting stops at 320 wide and grows down                                                         | Fixed (browser)                                                                                |
| 15  | Automatic changes unclear          | Silent                                                                                        | The status line says how many other lines rerouted after a move or resize                                                             | Fixed (browser) for reroutes only                                                              |
| 16  | Shortcuts not visible              | Tooltips only                                                                                 | The key is printed on each tool that has one                                                                                          | Fixed (browser)                                                                                |
| 17  | Line under Highlight               | 3 px yellow border                                                                            | Removed, also from the icon                                                                                                           | Fixed (browser)                                                                                |

## Second pass

An independent review of the first pass, with random boards and awkward clicks.

| #   | What the first pass missed                                                                                         | Change                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| 1   | Only pasted Mermaid got automatic lines. Opened files and the source dialog kept straight lines, some behind cards | Mermaid without saved places gets automatic lines however it arrives. An explicit choice of line is kept |
| 6   | A new line let go 5 to 40 px from its own card made a stray card                                                   | That takes the line back. The plus button still makes one                                                |
| 10  | Later branches of a stem, and lines planned before their neighbours, could lie on top of an unrelated line         | Every line is checked against the finished board, and a stem moves as a whole                            |

On 300 random boards with 4,061 automatic lines, pairs of unrelated lines lying
on top of each other: 246 on 0.14.1, 177 after the first pass, 13 now. Lines
through a card: 169, 0 and 0. These boards are denser than most real ones.

CI failed after the first pass because the starting board opened at another zoom
and a resize in `tests/advanced.mjs` then snapped two cards together. That test
and `tests/interactions.mjs` also measured cards while the view was still moving.

## Known limits

- About 1 in 130 automatic lines still has a jog of a few pixels where two ports almost line up.
- Two connected cards that touch leave no visible line to select. This is not new.
- Boards already saved keep their card sizes and positions. Automatic lines on
  them may take different routes than before; chosen sides, ports and bends do not.
- Stems, sides and hops are drawn, not saved. Other Mermaid viewers route their own way.
- Rows 9, 11, 14, 15 and 17, the separation of unrelated lines, and trackpad feel are
  untested in Obsidian.
