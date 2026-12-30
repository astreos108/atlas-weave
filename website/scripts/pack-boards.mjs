// Rebuilds the starter pack after a board changes. Needs the zip command.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const folder = "AtlasWeave starter boards";
const out = resolve("public/templates/atlasweave-starter-boards.zip");
const work = mkdtempSync(join(tmpdir(), "boards-"));
cpSync("public/templates/files", join(work, folder), { recursive: true });
const files = readdirSync(join(work, folder)).sort();
const date = new Date("2026-12-27T12:00:00Z");
for (const file of files) utimesSync(join(work, folder, file), date, date);
rmSync(out, { force: true });
execFileSync("zip", ["-X", "-q", out, ...files.map((file) => `${folder}/${file}`)], { cwd: work });
rmSync(work, { recursive: true });
console.log(`Packed ${files.length} files`);
