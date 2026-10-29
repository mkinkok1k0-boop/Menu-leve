#!/usr/bin/env node
// Serves web-dist/ the way Cloudflare Pages serves a Direct Upload project:
// static files only, no SPA fallback, no directory listing, 404 for unknown
// paths, `_headers` and `_redirects` are configuration and are never served.
// Matching rules from `_headers` are applied so local checks see the same
// security and cache headers as production.
//
// Usage:
//   npm run serve:dist            # http://127.0.0.1:4180
//   node scripts/serve-dist.mjs 5000
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { headersFor, parseHeaders } from "./headers.mjs";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".xml": "application/xml"
};

const NON_PUBLIC = /(^|[\\/])(_headers|_redirects|_routes\.json)$/;

export function createDistServer(root) {
  const base = resolve(root);
  const headersPath = join(base, "_headers");
  const rules = existsSync(headersPath) ? parseHeaders(readFileSync(headersPath, "utf8")) : [];

  const server = createServer((request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith("/")) pathname += "index.html";
      const relative = normalize(pathname).replace(/^[/\\]+/, "");
      const file = resolve(join(base, relative));
      const inside = file === base || file.startsWith(base + sep);
      const isFile = inside && existsSync(file) && statSync(file).isFile();

      if (!isFile || NON_PUBLIC.test(file)) {
        response.writeHead(404, {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store"
        });
        response.end("Not found");
        return;
      }

      const headers = {
        "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream",
        "content-length": statSync(file).size,
        // Pages' default for files without an explicit rule.
        "cache-control": "public, max-age=0, must-revalidate"
      };
      for (const header of headersFor(rules, pathname)) {
        headers[header.name.toLowerCase()] = header.value;
      }

      response.writeHead(200, headers);
      createReadStream(file).pipe(response);
    } catch {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      response.end("Bad request");
    }
  });

  return {
    server,
    listen(port = 0) {
      return new Promise((resolveListen, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => {
          resolveListen(`http://127.0.0.1:${server.address().port}`);
        });
      });
    },
    close() {
      return new Promise((resolveClose) => server.close(resolveClose));
    }
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "web-dist");
  if (!existsSync(join(root, "index.html"))) {
    console.error("web-dist/index.html is missing. Run: npm run build");
    process.exit(1);
  }
  const port = Number(process.argv[2] || process.env.PORT || 4180);
  const app = createDistServer(root);
  const url = await app.listen(port);
  console.log(`Serving the exact deploy artifact at ${url}`);
  console.log("No SPA fallback and no directory listing: this is how Pages behaves.");
  console.log("Press Ctrl+C to stop.");
}
