// Minimal reader for Cloudflare Pages `_headers` files.
//
// Format:
//   /path/pattern
//     Header-Name: value
//
// A non-indented line starts a new block; indented lines are headers.
// Used by the artifact verifier and by the deployment preflight so that both
// agree on what the file means.

export function parseHeaders(text) {
  const rules = [];
  let current = null;
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trimEnd();
    if (!line.trim()) {
      current = null;
      return;
    }
    if (/^\s/.test(line)) {
      const colon = line.indexOf(":");
      if (!current) {
        rules.push({ line: index + 1, pattern: null, headers: [], malformed: "header outside a path block" });
        return;
      }
      if (colon <= 0) {
        current.malformed = `line ${index + 1}: header has no name/value separator`;
        return;
      }
      current.headers.push({
        name: line.slice(0, colon).trim(),
        value: line.slice(colon + 1).trim(),
        line: index + 1
      });
      return;
    }
    current = { line: index + 1, pattern: line.trim(), headers: [] };
    rules.push(current);
  });
  return rules;
}

/**
 * Returns the headers that apply to `pathname`, in declaration order.
 * Supports the two forms Pages documents: an exact path and a trailing `*`.
 */
export function headersFor(rules, pathname) {
  const result = [];
  for (const rule of rules) {
    if (!rule.pattern) continue;
    const pattern = rule.pattern.replace(/^\/?/, "/");
    const matches = pattern === "/*"
      || (pattern.endsWith("/*") && pathname.startsWith(pattern.slice(0, -1)))
      || pattern === pathname;
    if (!matches) continue;
    for (const header of rule.headers) {
      const existing = result.findIndex((item) => item.name.toLowerCase() === header.name.toLowerCase());
      if (existing >= 0) result.splice(existing, 1);
      result.push(header);
    }
  }
  return result;
}
