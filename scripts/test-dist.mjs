#!/usr/bin/env node
// Runs the browser suite against the exact deploy artifact instead of the Vite
// dev server. This is the closest local equivalent to clicking through the
// published site: same files, same 404 behaviour, same `_headers` rules.
//
// Usage: npm run test:dist
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createDistServer } from "./serve-dist.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "web-dist");

if (!existsSync(join(outDir, "index.html"))) {
  console.error("web-dist/index.html is missing. Run: npm run build");
  process.exit(1);
}

const app = createDistServer(outDir);
const base = await app.listen(0);
console.log(`Testing the deploy artifact at ${base}`);

const child = spawn(process.execPath, [join(root, "tests", "saas-browser-tests.mjs")], {
  cwd: root,
  env: { ...process.env, MENU_LEVE_TEST_URL: base },
  stdio: "inherit"
});

const code = await new Promise((resolveExit) => {
  child.on("error", (error) => {
    console.error(error);
    resolveExit(1);
  });
  child.on("exit", (exitCode, signal) => resolveExit(signal ? 1 : exitCode ?? 1));
});

await app.close();
process.exit(code);
