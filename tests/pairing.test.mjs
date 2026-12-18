import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { authenticateBridge } from "../mcp/pairing.mjs";
test("Bridge discovery binds session and port to a paired vault", () => {
  const key = "aa".repeat(32),
    session = "bb".repeat(32);
  const sign = (role) =>
    createHmac("sha256", key)
      .update(role + ":1234:" + session)
      .digest("hex");
  const info = { version: 2, port: 1234, session, proof: sign("server") };
  assert.equal(authenticateBridge(info, key), sign("client"));
  for (const override of [
    { port: 1235 },
    { session: key },
    { proof: sign("client") },
    { version: 1 },
  ])
    assert.throws(() => authenticateBridge({ ...info, ...override }, key));
  for (const invalid of [undefined, "", session])
    assert.throws(() => authenticateBridge(info, invalid));
});
