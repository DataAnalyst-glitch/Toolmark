import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const srcFiles = () => walk(join(root, "src")).filter((f) => f.endsWith(".mjs"));

test("package.json has no dependencies key (Req 1.2)", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal("dependencies" in pkg, false);
});

test("no shell: true in src/ (Req 1.5)", () => {
  for (const f of srcFiles()) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /shell\s*:\s*true/, f);
  }
});

test("src/verdict.mjs has no import statement (Req 1.6)", () => {
  const text = readFileSync(join(root, "src", "verdict.mjs"), "utf8");
  assert.doesNotMatch(text, /^\s*import\b/m);
  assert.doesNotMatch(text, /\bimport\s*\(/);
  assert.doesNotMatch(text, /\brequire\s*\(/);
});

test("no fixture named .env* under test/ or docs/probes (Req 11.4)", () => {
  const files = [...walk(join(root, "test")), ...walk(join(root, "docs", "probes"))];
  const bad = files.filter((f) => /^\.env/i.test(f.split(/[\\/]/).pop()));
  assert.deepEqual(bad, []);
});

test('no "safe", "pass" or "clear" string literal as a label in src/ (Req 8.19)', () => {
  const re = /(["'`])(safe|pass|clear)\1/i;
  for (const f of srcFiles()) {
    assert.doesNotMatch(readFileSync(f, "utf8"), re, f);
  }
});
