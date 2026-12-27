/** Describe the difference between two board states in the person's terms. */
const name = (node) => {
  const text = (node.label || "")
    .split("\n")[0]
    .replace(/[*_=`]/g, "")
    .trim();
  return text
    ? `“${text.length > 32 ? `${text.slice(0, 31)}…` : text}”`
    : node.shape;
};
const subject = (nodes) =>
  nodes.length === 1 ? name(nodes[0]) : `${nodes.length} items`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function summarizeChange(before, after) {
  if (!before || !after)
    return { text: "edited the Mermaid source", ids: [], edge: null };
  const old = new Map(before.nodes.map((n) => [n.id, n]));
  const current = new Map(after.nodes.map((n) => [n.id, n]));
  const added = after.nodes.filter((n) => !old.has(n.id));
  const removed = before.nodes.filter((n) => !current.has(n.id));
  const kept = after.nodes.filter((n) => old.has(n.id));
  const differs = (key) =>
    kept.filter((n) => old.get(n.id)[key] && !same(old.get(n.id)[key], n[key]));
  const resized = differs("size");
  const shifted = differs("position");
  // A frame carries its members; naming the frame is enough.
  const carried = new Set(
    shifted.flatMap((n) => (n.shape === "frame" ? n.members || [] : [])),
  );
  const moved = shifted.filter((n) => !carried.has(n.id));
  const renamed = kept.filter((n) => old.get(n.id).label !== n.label);
  const plain = ({ label, position, size, members, ...rest }) => rest;
  const styled = kept.filter((n) => !same(plain(old.get(n.id)), plain(n)));
  const result = (text, nodes = [], edge = null) => ({
    text,
    ids: nodes.map((n) => n.id),
    edge,
  });
  if (added.length) return result(`added ${subject(added)}`, added);
  if (removed.length) return result(`deleted ${subject(removed)}`, removed);
  if (before.edges.length !== after.edges.length)
    return result(
      after.edges.length > before.edges.length
        ? "added a connection"
        : "deleted a connection",
      [],
      after.edges.length > before.edges.length ? after.edges.length - 1 : null,
    );
  if (renamed.length)
    return result(
      `edited ${subject(renamed.map((n) => old.get(n.id)))}`,
      renamed,
    );
  if (styled.length) return result(`restyled ${subject(styled)}`, styled);
  if (resized.length) return result(`resized ${subject(resized)}`, resized);
  if (moved.length) return result(`moved ${subject(moved)}`, moved);
  const edge = after.edges.findIndex((e, i) => !same(e, before.edges[i]));
  if (edge >= 0) return result("changed a connection", [], edge);
  return result("changed the board");
}
