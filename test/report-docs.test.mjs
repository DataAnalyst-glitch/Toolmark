import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const FORBIDDEN = /\b(ready|safe|safely|pass|clear)\b/i;

test("PR template has the three required parts and no state words", () => {
  const t = read(".github/pull_request_template.md");
  assert.match(t, /^## Completion evidence$/m);
  assert.match(t, /Commands run \(with exit code\):/);
  assert.match(t, /Commands not run \(with the reason\):/);
  assert.match(t, /Open items before merge: N/);
  assert.match(t, /node src\/cli\.mjs report/);
  assert.match(t, /unchanged/);
  assert.doesNotMatch(t, FORBIDDEN);
});

test("steering file: front matter, length, forbidden words only in the listing sentence", () => {
  const t = read(".kiro/steering/report-wording.md");
  const m = /^---\n([\s\S]*?)\n---\n/.exec(t);
  assert.ok(m, "front matter present");
  assert.match(m[1], /^inclusion: fileMatch$/m);
  const pat = /^fileMatchPattern:\s*\[(.*)\]\s*$/m.exec(m[1]);
  assert.ok(pat, "fileMatchPattern is a bracketed list");
  const patterns = pat[1].split(",").map((s) => s.trim().replace(/^"|"$/g, "")).filter((s) => s.length > 0);
  assert.ok(patterns.length >= 1, "at least one non-empty pattern");
  assert.ok(patterns.includes("src/report/**"), "src/report/** is listed");
  assert.ok(t.trimEnd().split("\n").length < 60);
  assert.match(t, /contrast checked to the AA ratio/);
  const hits = t.split("\n").filter((l) => FORBIDDEN.test(l));
  assert.equal(hits.length, 1);
  for (const w of ["ready", "safe", "safely", "pass", "clear"]) assert.ok(hits[0].includes(`"${w}"`));
});
