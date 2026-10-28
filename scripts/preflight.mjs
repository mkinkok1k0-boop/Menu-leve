#!/usr/bin/env node
// Deployment preflight for the static build in web-dist/.
// Verifies that the folder about to be uploaded is self-contained, contains no
// development URLs or secrets, and fits the Cloudflare Pages free-plan limits.
import { readdir, readFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "web-dist");
const problems = [];
const warnings = [];

const MAX_FILES = 20000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

async function walk(dir, acc = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

if (!existsSync(outDir)) {
  console.error("FAIL web-dist/ is missing. Run: npm run build");
  process.exit(1);
}

const files = await walk(outDir);
let total = 0;
let largest = { path: "", size: 0 };
for (const file of files) {
  const info = await stat(file);
  total += info.size;
  if (info.size > largest.size) largest = { path: relative(outDir, file), size: info.size };
  if (info.size > MAX_FILE_BYTES) problems.push(`${relative(outDir, file)} exceeds the 25 MiB Pages file limit`);
}
if (files.length > MAX_FILES) problems.push(`${files.length} files exceeds the ${MAX_FILES} file limit`);

for (const required of ["index.html", "menu-preview.html", "_headers"]) {
  if (!existsSync(join(outDir, required))) problems.push(`missing required output file: ${required}`);
}

// Every local src/href in the built HTML must resolve to a real file.
for (const page of files.filter((file) => file.endsWith(".html"))) {
  const html = await readFile(page, "utf8");
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
  for (const ref of refs) {
    if (/^(#|https?:|mailto:|data:|javascript:)/i.test(ref)) continue;
    const target = resolve(dirname(page), ref.replace(/^\//, ""));
    if (!existsSync(target)) problems.push(`${relative(outDir, page)} references missing file: ${ref}`);
  }
}

// CSS asset references (fonts/images) must also exist.
for (const sheet of files.filter((file) => file.endsWith(".css"))) {
  const css = await readFile(sheet, "utf8");
  for (const match of css.matchAll(/url\((['"]?)([^'")]+)\1\)/g)) {
    const ref = match[2];
    if (/^(https?:|data:)/i.test(ref)) continue;
    const target = resolve(dirname(sheet), ref.replace(/^\//, ""));
    if (!existsSync(target)) problems.push(`${relative(outDir, sheet)} references missing asset: ${ref}`);
  }
}

// Built output must not carry secrets. Development URLs are checked in our own
// sources and in HTML/CSS: the bundled Supabase SDK legitimately contains
// strings such as its localhost default host and CORS allowlist entries.
const textFiles = files.filter((file) => /\.(html|js|css|json|svg|txt|webmanifest)$/i.test(file));
const secrets = [
  { pattern: /service_role|SUPABASE_SERVICE_ROLE_KEY/i, label: "Supabase service-role key reference" },
  { pattern: /sk_live_|sk_test_|-----BEGIN [A-Z ]*PRIVATE KEY-----/, label: "private key material" }
];
for (const file of textFiles) {
  const content = await readFile(file, "utf8");
  for (const { pattern, label } of secrets) {
    if (pattern.test(content)) problems.push(`${relative(outDir, file)} contains ${label}`);
  }
}
for (const file of files.filter((path) => /\.(html|css)$/.test(path))) {
  const content = await readFile(file, "utf8");
  if (/localhost|127\.0\.0\.1/i.test(content)) {
    problems.push(`${relative(outDir, file)} contains a development URL`);
  }
}
const sourceFiles = ["app.js", "menu-preview.js", "index.html", "menu-preview.html",
  join("lib", "menu-domain.js"), join("lib", "menu-preview.js")];
for (const name of sourceFiles) {
  const path = join(root, name);
  if (!existsSync(path)) continue;
  if (/localhost|127\.0\.0\.1/i.test(await readFile(path, "utf8"))) {
    problems.push(`${name} contains a development URL that would ship in the bundle`);
  }
}

const bundled = files.filter((file) => file.endsWith(".js"));
let supabaseConfigured = false;
for (const file of bundled) {
  if (/https:\/\/[a-z0-9-]+\.supabase\.co/.test(await readFile(file, "utf8"))) {
    supabaseConfigured = true;
    break;
  }
}
if (!supabaseConfigured) {
  warnings.push("Supabase URL is not compiled in: cloud accounts/saving are disabled, local draft mode still works.");
}

console.log("Menu Leve deployment preflight");
console.log(`  output:        ${outDir}`);
console.log(`  files:         ${files.length} / ${MAX_FILES}`);
console.log(`  total size:    ${(total / 1024 / 1024).toFixed(2)} MiB`);
console.log(`  largest file:  ${largest.path} (${(largest.size / 1024).toFixed(1)} KiB)`);
console.log(`  supabase:      ${supabaseConfigured ? "configured at build time" : "not configured (local draft mode)"}`);
for (const warning of warnings) console.log(`  WARN ${warning}`);
for (const problem of problems) console.log(`  FAIL ${problem}`);

if (problems.length) {
  console.error(`\nPreflight failed with ${problems.length} problem(s). Fix them before deploying.`);
  process.exit(1);
}
console.log("\nPreflight passed: web-dist/ is ready to upload.");
