# Reproducing the results

## Browser

```
npm ci
npm run check
npm run test:ui
npm run verify:reproducible
npm audit
```

One issue at a time: start `node tests/serve-browser.mjs 5213`, then run
`PAPER_SPEED_ONLY=23 node tests/paper-speed.mjs`.

## Obsidian (scratch vault only)

Never use a working vault for this.

1. Run `npm run build`. Copy `main.js`, `manifest.json` and `styles.css` to
   `<scratch vault>/.obsidian/plugins/atlasweave/`.
2. In that vault, open Settings → Community plugins, turn off Restricted mode
   and enable AtlasWeave. Check that `shasum -a 256 main.js` matches the copy.
3. Create an empty board. Press R, click, and type `Past` straight away. Press
   Enter, then Tab, type `End`, press Enter.
4. Select the connection, choose Insert idea into connection, type `Current`.
5. Add `Context` below `Past`. Press Cmd+D, drag the copy under `Current`, press
   Cmd+D again: it should land under `End`. Rename them `Tools + Capabilities`
   and `Milestones`.
6. Connect the rows, select all, press Shift+> to frame, and name the frame.
7. Undo and redo a rename. Select all and change the text size once. Move the
   frame by its title. Reconnect `Milestones` to `End`.
8. Pan and zoom, close and reopen the board, then restart Obsidian. Text, links,
   layout and view should return.
9. Repeat a look at 50%, 100% and 200% in light and dark. Try the trackpad pinch.
   Type with a composing input method and with a macOS text replacement.
10. With the keyboard only, build ten ideas: Tab adds a child, Shift+Enter a
    sibling, arrows move, Enter edits, Shift+T tidies the branch.

## Timing against paper

Have a person draw the same six boxes on paper and in AtlasWeave, three times
each in alternating order. Record seconds, wrong strokes and corrections.
