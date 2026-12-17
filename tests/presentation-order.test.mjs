import test from "node:test";
import assert from "node:assert/strict";
import { parse, serialize } from "../src/model.js";
import {
  orderedPresentationNodes,
  setPresentationPosition,
} from "../src/domain/presentation-order.js";

test("presentation order is chosen independently of graph order and survives reopening", () => {
  const model = parse(
    'flowchart LR\n  a["A"]\n  b["B"]\n  c["C"]\n  a --> b\n  b --> c',
  );
  setPresentationPosition(model, "c", 1);
  assert.deepEqual(
    orderedPresentationNodes(model).map((node) => node.id),
    ["c", "a", "b"],
  );
  const reopened = parse(serialize(model));
  assert.deepEqual(
    orderedPresentationNodes(reopened).map((node) => node.id),
    ["c", "a", "b"],
  );
  assert.deepEqual(reopened.edges, model.edges);
});
