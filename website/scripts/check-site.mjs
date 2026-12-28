// Checks the built site without a browser: links, page tags and the starter pack.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { pages, siteUrl } from "../site.config.js";

const ids = {};
const html = {};
for (const { path } of Object.values(pages)) {
  const file = join("dist", path, "index.html");
  html[file] = readFileSync(file, "utf8");
  ids[file] = new Set([...html[file].matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
}

for (const [file, text] of Object.entries(html)) {
  for (const [, url] of text.matchAll(/ (?:href|src|poster)="([^"]+)"/g)) {
    if (/^https:/.test(url)) continue;
    const [path, hash] = decodeURIComponent(url).split("#");
    let target = path ? normalize(join(dirname(file), path)) : file;
    if (target.endsWith("/") || target === "dist" || target === dirname(target) + "/") target = join(target, "index.html");
    assert.ok(existsSync(target), `${file} links to missing ${url}`);
    if (hash) assert.ok(ids[target]?.has(hash), `${file} links to missing section ${url}`);
  }
  assert.equal([...text.matchAll(/<h1/g)].length, 1, `${file} needs one h1`);
  assert.ok(text.includes(`<link rel="canonical" href="${siteUrl}`), `${file} has no canonical link`);
  for (const [, json] of text.matchAll(/ld\+json">(.*?)<\/script>/g)) JSON.parse(json);
  for (const [tag] of text.matchAll(/<img [^>]+>/g)) assert.match(tag, / alt="[^"]+"/, `Image without text: ${tag}`);
}
assert.ok(existsSync("dist/social.png"), "The sharing image is missing");

const zip = "public/templates/atlasweave-starter-boards.zip";
const folder = "public/templates/files";
const names = readdirSync(folder).sort();
const packed = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n").sort();
assert.deepEqual(packed, names.map((name) => `AtlasWeave starter boards/${name}`));
for (const name of names) {
  const inside = execFileSync("unzip", ["-p", zip, `AtlasWeave starter boards/${name}`]);
  assert.ok(inside.equals(readFileSync(join(folder, name))), `${name} changed. Run npm run pack`);
}
console.log(`Checked ${Object.keys(html).length} pages and ${names.length} starter files`);
