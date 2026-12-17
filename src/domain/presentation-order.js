export function orderedPresentationNodes(model) {
  return model.nodes
    .map((node, index) => ({ node, index }))
    .sort(
      (a, b) =>
        (a.node.presentationOrder ?? a.index + 1) -
          (b.node.presentationOrder ?? b.index + 1) || a.index - b.index,
    )
    .map(({ node }) => node);
}

export function setPresentationPosition(model, id, position) {
  const nodes = orderedPresentationNodes(model);
  const from = nodes.findIndex((node) => node.id === id);
  if (
    from < 0 ||
    !Number.isInteger(position) ||
    position < 1 ||
    position > nodes.length
  )
    throw new Error("Invalid presentation position");
  nodes.splice(position - 1, 0, ...nodes.splice(from, 1));
  nodes.forEach((node, index) => {
    node.presentationOrder = index + 1;
  });
}
