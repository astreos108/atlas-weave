// Writes the page text into the built HTML, so it reads without JavaScript.
import { readFile, writeFile, rm } from "node:fs/promises";
import { pages, siteUrl } from "../site.config.js";

const { render } = await import("../.ssr/entry-server.js");
for (const [page, { path }] of Object.entries(pages)) {
  const file = `dist/${path}index.html`;
  const html = await readFile(file, "utf8");
  if (!html.includes("<!--page-->")) throw new Error(`${file} has no page slot`);
  await writeFile(file, html.replace("<!--page-->", () => render(page)));
}
const urls = Object.values(pages).map(({ path }) => `  <url><loc>${siteUrl}${path}</loc></url>`);
await writeFile(
  "dist/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
);
await writeFile("dist/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`);
await writeFile(
  "dist/404.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Page not found | AtlasWeave</title><style>body{font:18px/1.6 system-ui,sans-serif;margin:18vh auto;max-width:32em;padding:0 24px;color:#262434}a{color:#5b38c4}</style><h1>This page is not here.</h1><p>The link may be old. <a href="${siteUrl}">Go to the AtlasWeave home page</a>.</p></html>\n`,
);
await rm(".ssr", { recursive: true });
