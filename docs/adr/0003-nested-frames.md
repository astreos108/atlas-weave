# ADR 0003: Nested frames

Status: Accepted, 2026-12-26. Replaces the “no nested frames” constraint in ADR 0001.

Context: The saved format and the move, copy and delete operations already accept
a frame as a member of another frame, and people build boards that way. The
documents said otherwise, and nested frames looked the same as their parent.

Decision: Frames may contain frames. Each object has one owner. Cycles and shared
members are rejected when a board is read and whenever membership changes. The
format is unchanged, so no migration is needed and old boards open as before.
Each frame's title takes 36 units above its box, which placement, fitting and
frame creation reserve. An object with no saved owner belongs to the smallest
frame that fully contains it; partial overlap never joins a frame.

Consequences: Generic Mermaid viewers do not show the nesting. Imported nested
subgraphs remain source-only. Making room inside a frame can enlarge its parents.
