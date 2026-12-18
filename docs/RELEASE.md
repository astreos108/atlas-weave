AtlasWeave 0.13.2

The optional MCP bridge now uses Obsidian APIs for storage. The discovery file no longer contains a bearer token. Board editing requires no setup.

Existing MCP users must update the standalone adapter and plugin together. Copy the pairing key from AtlasWeave settings and set `ATLASWEAVE_BRIDGE_KEY` in the MCP server’s private environment. Restart the assistant. Keep the key out of shared configuration and version control.

Install by copying main.js, manifest.json and styles.css into .obsidian/plugins/atlasweave and reloading the plugin. Third-party notices are embedded in main.js.
