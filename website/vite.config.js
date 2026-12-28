import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { headFor } from "./scripts/head.mjs";

const local = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "page-head",
      transformIndexHtml: (html, { path }) =>
        html.replace("<!--head-->", headFor(path.includes("templates") ? "templates" : "home")),
    },
  ],
  resolve: { alias: { "@": local("./src") } },
  build: { rollupOptions: { input: [local("./index.html"), local("./templates/index.html")] } },
});
