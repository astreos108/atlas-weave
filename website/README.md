# AtlasWeave website

This standalone React and Vite site uses locally owned shadcn/ui-style components. Its dependencies and build output are separate from the Obsidian plugin.

```sh
cd website
npm ci
npm run dev
```

Run `npm run build` for a production build and `npm run preview` to serve that build locally. No hosting target or domain is configured. The build uses relative paths, so it works at a domain root or in a subfolder. Once a domain is chosen, add absolute `og:url` and `og:image` tags to `index.html`.

The screenshots and demonstration GIF are from the AtlasWeave release and the project's synthetic QA material. The workflow diagrams are illustrations. The Mermaid example is illustrative and does not include the complete AtlasWeave layout metadata.
