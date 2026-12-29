/**
 * Two people, or a person and an assistant, edit one board. An edit prepared
 * from an older version still applies when it leaves alone what changed since.
 */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byId = (model) => new Map(model.nodes.map((n) => [n.id, n]));
const describeEdge = ({ from, to, label }) => ({ from, to, label });

/** Pair each edge of `before` with the same edge in `after`, or null. */
export function matchEdges(before, after) {
  const free = new Set(after.keys());
  const take = (edge, equal) => {
    for (const index of free)
      if (equal(edge, after[index])) {
        free.delete(index);
        return index;
      }
    return null;
  };
  const exact = before.map((edge) => take(edge, same));
  // An edited connection is still that connection when its ends are unchanged.
  const pairs = before.map(
    (edge, i) =>
      exact[i] ?? take(edge, (a, b) => a.from === b.from && a.to === b.to),
  );
  return { exact, pairs, added: [...free] };
}

/** What is different, in the fields an assistant can act on. */
export function boardChanges(before, after) {
  if (!before || !after) return { source: true };
  const old = byId(before),
    now = byId(after);
  const updated = {};
  for (const [id, node] of now) {
    const was = old.get(id);
    if (!was) continue;
    const fields = [
      ...new Set([...Object.keys(was), ...Object.keys(node)]),
    ].filter((key) => !same(was[key], node[key]));
    if (fields.length) updated[id] = fields;
  }
  const { exact, pairs, added } = matchEdges(before.edges, after.edges);
  return {
    added: [...now.keys()].filter((id) => !old.has(id)),
    removed: [...old.keys()].filter((id) => !now.has(id)),
    updated,
    connectionsAdded: added.map((i) => describeEdge(after.edges[i])),
    connectionsRemoved: before.edges
      .filter((_, i) => pairs[i] === null)
      .map(describeEdge),
    connectionsUpdated: pairs
      .filter((index, i) => index !== null && exact[i] === null)
      .map((index) => describeEdge(after.edges[index])),
  };
}

const conflict = (what) =>
  new Error(
    `Revision conflict: ${what} changed after you read the board. Read it again before changing it`,
  );

/**
 * Restate operations written for `before` so they mean the same on `current`.
 * Throws when they touch something that is different now.
 */
export function rebaseOperations(before, current, operations) {
  if (!before || !current) throw conflict("the Mermaid source");
  const old = byId(before),
    now = byId(current),
    made = new Set();
  const { exact } = matchEdges(before.edges, current.edges);
  // Both lists follow the operations, because each one can shift later indices.
  const theirs = before.edges.map((edge, i) => ({ ...edge, key: i }));
  const ours = current.edges.map((edge, i) => ({
    ...edge,
    key: exact.includes(i) ? exact.indexOf(i) : null,
  }));
  const added = (edge) => {
    const entry = { ...edge, key: Symbol("added") };
    theirs.push(entry);
    ours.push(entry);
  };
  const indexOf = (index) => {
    const entry = theirs[index];
    if (!entry) throw new Error("Edge index does not exist");
    const at = ours.findIndex((edge) => edge.key === entry.key);
    if (at < 0) throw conflict(`connection ${entry.from} to ${entry.to}`);
    return at;
  };
  const unchanged = (id, fields) => {
    if (made.has(id)) return;
    const was = old.get(id),
      is = now.get(id);
    if (!was) throw new Error(`Node does not exist: ${id}`);
    if (
      !is ||
      (fields ? fields.some((key) => !same(was[key], is[key])) : !same(was, is))
    )
      throw conflict(`"${id}"`);
  };
  const exists = (id) => {
    if (!made.has(id) && !now.has(id)) throw conflict(`"${id}"`);
  };
  const connections = (edges, id) =>
    edges.filter((e) => e.from === id || e.to === id).map((e) => e.key);
  return operations.map((op) => {
    switch (op.type) {
      case "add_node":
        if (op.node?.id && now.has(op.node.id) && !old.has(op.node.id))
          throw conflict(`the ID "${op.node.id}"`);
        made.add(op.node?.id);
        return op;
      case "update_node":
        unchanged(op.id, Object.keys(op.changes || {}));
        return op;
      case "remove_node":
      case "remove_frame":
        unchanged(op.id);
        if (!same(connections(theirs, op.id), connections(ours, op.id)))
          throw conflict(`a connection of "${op.id}"`);
        for (const edges of [theirs, ours])
          for (let i = edges.length - 1; i >= 0; i--)
            if (edges[i].from === op.id || edges[i].to === op.id)
              edges.splice(i, 1);
        return op;
      case "add_edge":
        exists(op.edge?.from);
        exists(op.edge?.to);
        added(op.edge);
        return op;
      case "update_edge":
        return { ...op, index: indexOf(op.index) };
      case "remove_edge": {
        const index = indexOf(op.index);
        theirs.splice(op.index, 1);
        ours.splice(index, 1);
        return { ...op, index };
      }
      case "move_nodes":
      case "arrange":
      case "create_frame":
        for (const id of Array.isArray(op.ids) ? op.ids : [])
          unchanged(id, ["position", "size", "members"]);
        if (op.type === "create_frame") {
          if (now.has(op.id) && !old.has(op.id))
            throw conflict(`the ID "${op.id}"`);
          made.add(op.id);
        }
        return op;
      default:
        return op;
    }
  });
}
