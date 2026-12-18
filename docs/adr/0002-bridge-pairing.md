# 0002 Pair the optional desktop bridge

The vault adapter cannot set owner-only permissions. Keep a random pairing key in Obsidian secret storage and supply it separately to the external adapter through ATLASWEAVE_BRIDGE_KEY. The plugin uses the vault adapter to publish only a port, session nonce and server HMAC. The client verifies this metadata before sending a distinct session-specific client HMAC to loopback. Redirects are disabled.

Existing users must update both components and pair once. Protect the client environment and clipboard. To revoke a key, disable the bridge, delete atlasweave-mcp-pairing in Secret storage and re-enable it. Other plugins with access to secret storage remain trusted.
