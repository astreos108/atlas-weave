AtlasWeave 0.11.0 enhances diagram rendering with a Pele adapter while retaining a Mermaid compatibility fallback. AtlasWeave continues to own visual editing, rich text, frames, source links, saved geometry and connector interactions; Pele is a rendering enhancement, not the editor or file format.

- Translate Pele SVG into AtlasWeave editing hooks on the main canvas and clipboard import path.
- Preserve saved Mermaid source and Board layout metadata.
- Use existing board theme tokens for source-only previews.
- Keep remote-image guards and SVG sanitization.
- Patch compatible cross-spawn and minimatch dependencies.

Desktop Obsidian 1.13.0 or later. Download main.js, manifest.json, styles.css and THIRD_PARTY_NOTICES.txt into your vault's CONFIG_DIR/plugins/atlasweave/ folder (usually .obsidian/plugins/atlasweave/). Enable AtlasWeave. Existing .board files and MRMD badges remain unchanged.
