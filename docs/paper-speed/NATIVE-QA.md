# Native keyboard verification

AI-generated QA record. Tested with the local release candidate in the clean AtlasWeave-Paper-QA vault, Obsidian 1.16.2.

- Focused an empty board and pressed Enter. A new card opened with its placeholder selected.
- Typed Parent immediately. All letters appeared in the editor.
- Pressed Enter, then Tab. A connected child opened for typing.
- Typed Child, pressed Enter, Shift+Tab, then Enter. Parent was selected for editing.
- Committed, flushed, closed the view and reopened the board. Saved Mermaid contained exactly Parent, Child and one edge.
- Earlier native test created the six Harness Engineering cards through typing and branching, then framed all six.

The earlier QA error buffer contained Obsidian app.js isShown errors. Clearing and reloading the build produced no captured errors. Their origin is unconfirmed. Real IME input, trackpad feel and full app restart remain unverified. Contextual toolbar overlap remains documented.
