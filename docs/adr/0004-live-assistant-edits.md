# ADR 0004: Live assistant edits

Status: Proposed, 2026-12-29. Keeps the pairing in ADR 0002 unchanged.

Context: Bridge edits were written to the file, and the open board was then
mounted again. That ended the person's typing and lost their selection and undo
history. Any edit by the person also made the assistant's next write fail.

Decision: An open board is the owner of its document, so assistant edits go
through it: same history, same save queue, one undo step for each call. An open
text editor stays in place in the DOM while the board is drawn around it. Edits
wait up to 10 seconds for a drag or an open source dialog to end.

The bridge remembers recent versions it handed out. When the board has changed
since the version an edit names, the edit is compared with both. It applies when
it touches nothing that changed, field by field for shapes and by identity for
connections. Otherwise it is refused, and the person's version stays. Whole
source replacement is never merged.

Consequences: Merging is only as fine as the operations; two edits to one label
always conflict. Versions are kept in memory, so after Obsidian restarts a late
edit is refused. This is one person and local assistants on one device. It is
not the design for sharing a board between people.
