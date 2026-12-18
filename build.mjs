import { build } from "esbuild";
import { appendFile, copyFile, mkdir, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { writeNotices } from "./scripts/license-notices.mjs";
const result = await build({
  entryPoints: ["src/plugin.js"],
  bundle: true,
  plugins: [
    {
      name: "obsidian-mermaid",
      setup(builder) {
        builder.onResolve(
          { filter: /^\.\/legacy-mermaid-renderer\.js$/ },
          () => ({
            path: resolve("src/obsidian-mermaid-renderer.js"),
          }),
        );
      },
    },
  ],
  external: ["obsidian", "electron", "node:*"],
  format: "cjs",
  platform: "browser",
  target: "es2022",
  outfile: "main.js",
  minify: true,
  legalComments: "eof",
  metafile: true,
  logLevel: "info",
});
const notices = await writeNotices(Object.keys(result.metafile.inputs));
// Obsidian only installs the plugin script, manifest and stylesheet.
await appendFile(
  "main.js",
  "\n/*!\n" + notices.replaceAll("*/", "* /") + "\n*/\n",
);
const { size } = await stat("main.js");
if (size >= 5_000_000)
  throw new Error(
    `main.js is ${size} bytes. Keep it below 5 MB for Obsidian Sync Standard.`,
  );
await mkdir("dist", { recursive: true });
for (const file of [
  "main.js",
  "styles.css",
  "manifest.json",
  "THIRD_PARTY_NOTICES.txt",
])
  await copyFile(file, `dist/${file}`);
await writeFile(
  "dist/build-inputs.json",
  JSON.stringify(result.metafile, null, 2) + "\n",
);
