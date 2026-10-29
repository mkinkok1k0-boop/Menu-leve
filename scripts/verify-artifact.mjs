#!/usr/bin/env node
// Verifies the deploy artifact through real HTTP, either locally (served with
// Pages-like 404/header behaviour) or against a live deployment:
//
//   node scripts/verify-artifact.mjs                      # local web-dist/
//   node scripts/verify-artifact.mjs https://<site>       # live site
//
// It checks the things that break a Pages deployment: missing hashed assets,
// missing security headers, a missing cache rule, SPA-style 404 fallbacks, and
// configuration files becoming public. It is not a browser test; the console
// and interaction checks live in tests/saas-browser-tests.mjs.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createDistServer } from "./serve-dist.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "web-dist");
const liveUrl = process.argv[2]?.replace(/\/$/, "") ?? null;
const problems = [];
let checks = 0;

function check(name, condition, detail = "") {
  checks += 1;
  if (condition) console.log(`PASS ${name}`);
  else {
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
    problems.push(name);
  }
}

async function walk(dir, acc = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

async function fetchText(base, pathname) {
  const response = await fetch(`${base}${pathname}`, { redirect: "manual" });
  return { response, body: await response.text() };
}

let server;
let base = liveUrl;
try {
  if (!base) {
    if (!existsSync(join(outDir, "index.html"))) {
      console.error("web-dist/index.html is missing. Run: npm run build");
      process.exit(1);
    }
    server = createDistServer(outDir);
    base = await server.listen(0);
    console.log(`Local Pages-like server: ${base}`);
  } else {
    console.log(`Live deployment: ${base}`);
  }

  const home = await fetchText(base, "/");
  check("/ returns 200", home.response.status === 200, `status ${home.response.status}`);
  check("/ is HTML", /text\/html/.test(home.response.headers.get("content-type") ?? ""),
    home.response.headers.get("content-type") ?? "no content-type");
  check("/ contains the app shell", /id="page-home"/.test(home.body) && /<title>Menu Leve/.test(home.body));
  check("/ has no directory listing", !/Index of \//.test(home.body));

  const expectedHeaders = [
    "x-content-type-options",
    "referrer-policy",
    "x-frame-options",
    "permissions-policy"
  ];
  for (const name of expectedHeaders) {
    check(`security header ${name} is present`, Boolean(home.response.headers.get(name)),
      "missing (is _headers uploaded?)");
  }

  const preview = await fetchText(base, "/menu-preview.html");
  check("menu-preview.html returns 200", preview.response.status === 200, `status ${preview.response.status}`);

  // Every same-origin asset referenced by either page must exist.
  const refs = new Set();
  for (const page of [home.body, preview.body]) {
    for (const match of page.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {
      const ref = match[1].split("#")[0].split("?")[0];
      if (ref && ref !== "/" && !ref.startsWith("//")) refs.add(ref);
    }
  }
  let assetStatuses = 0;
  let immutableAssets = 0;
  for (const ref of [...refs].sort()) {
    const response = await fetch(`${base}${ref}`, { redirect: "manual" });
    assetStatuses += 1;
    check(`asset ${ref} returns 200`, response.status === 200, `status ${response.status}`);
    if (ref.startsWith("/assets/")) {
      const cache = response.headers.get("cache-control") ?? "";
      const immutable = /max-age=31536000/.test(cache) && /immutable/.test(cache);
      if (immutable) immutableAssets += 1;
      check(`hashed asset ${ref} is immutable`, immutable, cache || "no cache-control");
      const type = response.headers.get("content-type") ?? "";
      if (ref.endsWith(".js")) check(`asset ${ref} is JavaScript`, /javascript/.test(type), type);
      if (ref.endsWith(".css")) check(`asset ${ref} is CSS`, /text\/css/.test(type), type);
    }
  }
  check("both pages reference at least 5 assets", refs.size >= 5, `${refs.size} refs`);
  console.log(`     ${assetStatuses} referenced files checked, ${immutableAssets} immutable`);

  // Pages must not fall back to index.html for unknown paths (no SPA routing).
  const missing = await fetchText(base, "/this-page-does-not-exist");
  check("unknown path returns 404", missing.response.status === 404, `status ${missing.response.status}`);
  check("404 does not serve the app shell", !/id="page-home"/.test(missing.body));
  const missingAsset = await fetchText(base, "/assets/does-not-exist.js");
  check("unknown asset returns 404", missingAsset.response.status === 404,
    `status ${missingAsset.response.status}`);

  // `_headers` is configuration, not a public file.
  const headersFile = await fetchText(base, "/_headers");
  check("_headers is not publicly served", headersFile.response.status === 404,
    `status ${headersFile.response.status}`);
} finally {
  await server?.close();
}

/* ------------------------------- local artifact fingerprint -------------- */

if (!liveUrl) {
  const files = (await walk(outDir)).sort();
  const aggregate = createHash("sha256");
  let total = 0;
  for (const file of files) {
    const bytes = await readFile(file);
    const digest = createHash("sha256").update(bytes).digest("hex");
    aggregate.update(`${relative(outDir, file).replaceAll("\\", "/")}:${digest}\n`);
    total += bytes.length;
  }
  console.log(`\nArtifact: ${files.length} files, ${(total / 1024 / 1024).toFixed(2)} MiB`);
  console.log(`Artifact SHA-256 (path:hash manifest): ${aggregate.digest("hex")}`);
}

if (problems.length) {
  console.error(`\n${problems.length} of ${checks} checks failed.`);
  process.exit(1);
}
console.log(`\nAll ${checks} HTTP checks passed${liveUrl ? " against the live site" : " against the local artifact"}.`);
