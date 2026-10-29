import { createServer } from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, join, extname, basename, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dist = join(root, "web-dist");
const suppliedUrl = process.argv[2]?.trim();
const checks = [];
let server;

function check(name, passed, detail = "") {
  checks.push({ name, passed: Boolean(passed), detail });
  console.log(`${passed ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
}

function readHeadersFile() {
  const candidates = [join(dist, "_headers"), join(root, "public", "_headers")];
  return candidates.reduce(async (previous, file) => {
    const already = await previous;
    if (already) return already;
    try { return await readFile(file, "utf8"); } catch { return null; }
  }, Promise.resolve(null));
}

function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(rawLine) && rawLine.trim().startsWith("/")) {
      current = { pattern: rawLine.trim(), headers: {} };
      rules.push(current);
      continue;
    }
    if (current) {
      const split = rawLine.trim().indexOf(":");
      if (split > 0) current.headers[rawLine.trim().slice(0, split).trim()] = rawLine.trim().slice(split + 1).trim();
    }
  }
  return rules;
}

function matchingHeaders(pathname, rules) {
  const result = new Headers();
  for (const rule of rules) {
    const matches = rule.pattern === "/*" || (rule.pattern === "/assets/*" && pathname.startsWith("/assets/"));
    if (!matches) continue;
    for (const [name, value] of Object.entries(rule.headers)) result.set(name, value);
  }
  return result;
}

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp"
};

async function startLocalPagesServer() {
  const headerText = await readHeadersFile();
  if (!headerText) throw new Error("No _headers file found in web-dist/ or public/.");
  const headerRules = parseHeaders(headerText);
  if (!headerRules.some((rule) => rule.pattern === "/*") || !headerRules.some((rule) => rule.pattern === "/assets/*")) {
    throw new Error("_headers must contain the global /* and immutable /assets/* blocks.");
  }
  await stat(join(dist, "index.html"));
  server = createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      let pathname;
      try { pathname = decodeURIComponent(reqUrl.pathname); } catch {
        res.writeHead(400); res.end("Bad request"); return;
      }
      if (pathname.includes("\\") || pathname.split("/").includes("..")) {
        res.writeHead(400); res.end("Bad request"); return;
      }
      const headers = matchingHeaders(pathname, headerRules);
      if (pathname === "/_headers") {
        const notFound = await readFile(join(dist, "404.html")).catch(() => Buffer.from("Not found"));
        res.writeHead(404, { ...Object.fromEntries(headers), "Content-Type": "text/html; charset=utf-8" });
        res.end(req.method === "HEAD" ? undefined : notFound); return;
      }
      if (pathname.endsWith(".html") && pathname !== "/index.html" && pathname !== "/404.html") {
        const location = pathname.slice(0, -5) + reqUrl.search;
        res.writeHead(308, { ...Object.fromEntries(headers), Location: location, "Cache-Control": "public, max-age=0, must-revalidate" });
        res.end(); return;
      }
      let filePath = pathname === "/" ? "/index.html" : pathname;
      if (!extname(filePath)) {
        const htmlCandidate = resolve(dist, `.${filePath}.html`);
        const directCandidate = resolve(dist, `.${filePath}`);
        try { await stat(htmlCandidate); filePath += ".html"; }
        catch { try { await stat(directCandidate); } catch { /* served as 404 below */ } }
      }
      const absolute = resolve(dist, `.${filePath}`);
      // Use path.relative rather than a string-prefix check: Windows paths use backslashes.
      const relativePath = relative(resolve(dist), absolute);
      if (isAbsolute(relativePath) || relativePath === ".." || /^\.\.(?:[\\/]|$)/.test(relativePath)) {
        res.writeHead(400); res.end("Bad request"); return;
      }
      let body;
      let status = 200;
      try { body = await readFile(absolute); }
      catch {
        status = 404;
        body = await readFile(join(dist, "404.html")).catch(() => Buffer.from("Not found"));
      }
      const extension = status === 404 ? ".html" : extname(absolute).toLowerCase();
      if (!headers.has("Content-Type")) headers.set("Content-Type", mimeTypes[extension] || "application/octet-stream");
      if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-cache");
      res.writeHead(status, Object.fromEntries(headers));
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Local verification server error");
    }
  });
  await new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  const address = server.address();
  return `http://127.0.0.1:${address.port}`;
}

async function request(baseUrl, path, redirect = "manual") {
  const response = await fetch(new URL(path, baseUrl), { redirect, signal: AbortSignal.timeout(12000) });
  return { response, body: await response.text(), url: response.url };
}

async function main() {
  let baseUrl = suppliedUrl;
  if (baseUrl) {
    try {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== "https:" && parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
        throw new Error("Use an HTTPS production URL or a localhost test URL.");
      }
      baseUrl = parsed.toString().replace(/\/$/, "");
    } catch (error) {
      throw new Error(`Invalid deployment URL: ${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    baseUrl = await startLocalPagesServer();
  }

  console.log(`Pages verification: ${baseUrl}`);
  const rootPage = await request(baseUrl, "/");
  check("/ returns 200", rootPage.response.status === 200, `status ${rootPage.response.status}`);
  check("/ is HTML", (rootPage.response.headers.get("content-type") || "").toLowerCase().includes("text/html"));
  check("/ contains the app shell", rootPage.body.includes('id="page-home"') && rootPage.body.includes('id="auth-config-status"'));
  check("/ has no directory listing", !/<title>Index of\//i.test(rootPage.body) && !/^\s*Index of\//im.test(rootPage.body));

  for (const [header, label] of [
    ["x-content-type-options", "security header x-content-type-options is present"],
    ["referrer-policy", "security header referrer-policy is present"],
    ["x-frame-options", "security header x-frame-options is present"],
    ["permissions-policy", "security header permissions-policy is present"],
    ["content-security-policy", "security header content-security-policy includes the Supabase origin"]
  ]) {
    const value = rootPage.response.headers.get(header) || "";
    const passed = header === "content-security-policy"
      ? value.includes("default-src 'self'") && value.includes("blpuuiegvfpuokmkmooq.supabase.co")
      : Boolean(value.trim());
    check(label, passed, passed ? "" : "missing or incomplete");
  }

  const previewAlias = await request(baseUrl, "/menu-preview.html", "manual");
  const location = previewAlias.response.headers.get("location") || "";
  let targetPath = "";
  try { targetPath = new URL(location, baseUrl).pathname; } catch { /* left empty */ }
  check("menu-preview.html redirects to the extensionless Pages URL", previewAlias.response.status === 308 && targetPath === "/menu-preview", `status ${previewAlias.response.status}${location ? `, location ${location}` : ""}`);

  const previewPage = await request(baseUrl, "/menu-preview", "manual");
  check("/menu-preview returns 200 HTML", previewPage.response.status === 200 && (previewPage.response.headers.get("content-type") || "").toLowerCase().includes("text/html"), `status ${previewPage.response.status}`);
  check("/menu-preview contains the example menu", previewPage.body.toLowerCase().includes("menu") && !previewPage.body.includes('id="page-home"'));

  const assetRefs = new Set();
  for (const body of [rootPage.body, previewPage.body]) {
    for (const match of body.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
      try {
        const asset = new URL(match[1], baseUrl);
        if (asset.origin === new URL(baseUrl).origin && asset.pathname.startsWith("/assets/")) assetRefs.add(asset.pathname);
      } catch { /* ignore non-URL values */ }
    }
  }
  // Vite may place lazily-loaded example code in a hashed chunk referenced from JavaScript,
  // not directly from HTML. Include same-origin static/dynamic JavaScript imports in verification.
  const directlyReferencedScripts = [...assetRefs].filter((path) => /\.(?:m?js)$/i.test(path));
  for (const scriptPath of directlyReferencedScripts) {
    const scriptResult = await request(baseUrl, scriptPath);
    if (scriptResult.response.status !== 200) continue;
    for (const match of scriptResult.body.matchAll(/(?:import\s*\(\s*|from\s*)["']([^"']+\.(?:m?js)(?:\?[^"']*)?)["']/g)) {
      try {
        const asset = new URL(match[1], new URL(scriptPath, baseUrl));
        if (asset.origin === new URL(baseUrl).origin && asset.pathname.startsWith("/assets/")) assetRefs.add(asset.pathname);
      } catch { /* ignore non-URL values */ }
    }
  }
  check("HTML and JavaScript reference all expected built assets", assetRefs.size >= 5, `${assetRefs.size} unique referenced assets including lazy-loaded chunks`);

  const assetBodies = [];
  for (const assetPath of [...assetRefs].sort()) {
    const result = await request(baseUrl, assetPath);
    const ok = result.response.status === 200;
    check(`asset ${assetPath} returns 200`, ok, `status ${result.response.status}`);
    const cacheControl = result.response.headers.get("cache-control") || "";
    const immutable = /immutable/i.test(cacheControl) && /max-age=31536000/i.test(cacheControl);
    check(`hashed asset ${assetPath} is immutable`, ok && immutable, cacheControl || "missing cache-control");
    const ext = extname(assetPath).toLowerCase();
    const contentType = (result.response.headers.get("content-type") || "").toLowerCase();
    const typePass = ext === ".js" ? /javascript|ecmascript/.test(contentType) : ext === ".css" ? contentType.includes("text/css") : ext === ".svg" ? contentType.includes("image/svg+xml") : true;
    check(`asset ${assetPath} has the expected content type`, ok && typePass, contentType || "missing content-type");
    assetBodies.push(assetPath + "\0" + result.body);
  }

  const unknownPath = await request(baseUrl, "/__menu_leve_404_check__");
  check("unknown path returns 404", unknownPath.response.status === 404, `status ${unknownPath.response.status}`);
  check("404 does not serve the app shell", unknownPath.response.status === 404 && !unknownPath.body.includes('id="page-home"') && unknownPath.body.toLowerCase().includes("não encontrada"));
  const unknownAsset = await request(baseUrl, "/assets/__menu_leve_missing_asset__.js");
  check("unknown asset returns 404", unknownAsset.response.status === 404, `status ${unknownAsset.response.status}`);
  const headerFile = await request(baseUrl, "/_headers");
  const publicHeadersLeak = headerFile.body.includes("X-Content-Type-Options:") || headerFile.body.includes("Cache-Control: public, max-age");
  check("_headers is not publicly served", headerFile.response.status === 404 && !publicHeadersLeak, `status ${headerFile.response.status}`);

  const checksum = createHash("sha256").update(rootPage.body).update("\0").update(previewPage.body).update("\0").update(assetBodies.join("\n")).digest("hex");
  console.log(`Served-content SHA-256: ${checksum}`);
  console.log(`\n${checks.filter((item) => !item.passed).length} of ${checks.length} checks failed.`);
  if (checks.some((item) => !item.passed)) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (server) await new Promise((resolvePromise) => server.close(resolvePromise));
}
