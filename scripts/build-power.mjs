#!/usr/bin/env node
// Builds power/server/src from src/: the static import closure of the MCP server, the collector
// and the owner CLI, plus the probe coverage data. Node built-ins only. Design: "Power (FR-14)".
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const ENTRIES = Object.freeze(["src/mcp.mjs", "src/collector.mjs", "src/cli.mjs"]);
export const EXTRA_FILES = Object.freeze(["src/report/probe-coverage.json"]);
export const DEFAULT_OUT = join(ROOT, "power", "server");

const toPosix = (p) => p.replace(/\\/g, "/");

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");
}

/** Local specifiers in a module: `from "./x"`, `export ... from`, `import "./x"`, `import("./x")`. */
export function localImports(text) {
  const src = stripComments(text);
  const found = new Set();
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"'\r\n]+)\1/g;
  let m;
  while ((m = re.exec(src)) !== null) found.add(m[2]);
  return [...found];
}

/** Sorted repo-relative posix paths: the import closure of `entries` plus the extra data files. */
export function closure(entries = ENTRIES, root = ROOT) {
  const seen = new Set();
  const stack = entries.map((e) => posix.normalize(toPosix(e)));
  while (stack.length > 0) {
    const rel = stack.pop();
    if (seen.has(rel)) continue;
    const abs = join(root, rel);
    if (!existsSync(abs)) throw new Error(`build-power: missing file ${rel}`);
    seen.add(rel);
    if (!rel.endsWith(".mjs") && !rel.endsWith(".js")) continue;
    for (const spec of localImports(readFileSync(abs, "utf8"))) {
      stack.push(posix.normalize(posix.join(posix.dirname(rel), spec)));
    }
  }
  for (const extra of EXTRA_FILES) {
    if (!existsSync(join(root, extra))) throw new Error(`build-power: missing file ${extra}`);
    seen.add(extra);
  }
  return [...seen].sort();
}

/** Deletes `<outDir>/src`, then copies the closure to `<outDir>/<path>` (LF endings). Returns the list. */
export function build(outDir = DEFAULT_OUT, root = ROOT) {
  const files = closure(ENTRIES, root);
  rmSync(join(outDir, "src"), { recursive: true, force: true });
  for (const rel of files) {
    const text = readFileSync(join(root, rel), "utf8").replace(/\r\n/g, "\n");
    const dst = join(outDir, rel);
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, text);
  }
  return files;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const files = build(DEFAULT_OUT);
  process.stdout.write(`build-power: ${files.length} files copied to power/server\n`);
}
