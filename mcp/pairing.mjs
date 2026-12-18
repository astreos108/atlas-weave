import { createHmac, timingSafeEqual } from "node:crypto";

export function authenticateBridge(config, key) {
  if (typeof key !== "string" || !/^[a-f0-9]{64}$/.test(key))
    throw new Error(
      "Set ATLASWEAVE_BRIDGE_KEY using the pairing key in AtlasWeave settings.",
    );
  const { version, port, session, proof } = config;
  const hex = (value) =>
    typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  if (
    version !== 2 ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !hex(session) ||
    !hex(proof)
  )
    throw new Error(
      "Invalid bridge configuration. Update AtlasWeave and the MCP adapter together.",
    );
  const sign = (role) =>
    createHmac("sha256", key)
      .update([role, port, session].join(":"))
      .digest("hex");
  if (!timingSafeEqual(Buffer.from(sign("server")), Buffer.from(proof)))
    throw new Error("Bridge pairing failed. Check your vault and pairing key.");
  return sign("client");
}
