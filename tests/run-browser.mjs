import { spawn } from "node:child_process";
const port = process.env.ATLASWEAVE_TEST_PORT || "5199",
  url = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["tests/serve-browser.mjs", port], {
  stdio: "pipe",
});
let errors = "";
server.stderr.on("data", (chunk) => (errors += chunk));
const run = (file) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [`tests/${file}.mjs`], {
      stdio: "inherit",
      env: { ...process.env, ATLASWEAVE_TEST_URL: url },
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code ? reject(new Error(`${file} failed (${code})`)) : resolve(),
    );
  });
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      ready = (await fetch(url)).ok;
    } catch {
      /* Wait for local Vite startup. */
    }
    if (ready) break;
    if (server.exitCode !== null)
      throw new Error(errors || "Test server stopped");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error("Test server did not start");
  for (const file of [
    "browser",
    "keyboard-speed",
    "toolbar-overlap",
    "tooltips",
    "guide",
    "minimap",
    "live-assistant",
    "paper-speed",
    "paper-speed-task",
    "recording-findings",
    "positioning",
    "advanced",
    "connector-editing",
    "direct-connectors",
    "foundation",
    "public-release",
    "text-editing",
    "text-annotations",
    "live-writing",
    "inline-links",
    "math-rendering",
    "content-cards",
  ])
    await run(file);
} finally {
  server.kill();
}
