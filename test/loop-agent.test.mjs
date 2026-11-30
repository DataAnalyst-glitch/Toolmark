import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const text = readFileSync(join(root, ".kiro", "agents", "toolmark-reviewer.md"), "utf8").replace(/\r\n/g, "\n");
const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
const front = m ? m[1] : "";
const body = m ? m[2] : "";

function block(key) {
  const re = new RegExp(`^${key}:[^\\n]*\\n((?:[ \\t]+[^\\n]*\\n?|\\n)*)`, "m");
  const r = re.exec(front + "\n");
  return r ? r[1] : "";
}

test("front matter has the required keys", () => {
  assert.ok(m, "front matter present");
  assert.match(front, /^name: toolmark-reviewer$/m);
  assert.match(front, /^description: \S.*$/m);
  assert.match(front, /^tools:\s*$/m);
  assert.match(front, /^permissions:\s*$/m);
  assert.match(front, /^[ \t]+rules:\s*$/m);
  assert.match(front, /^resources:\s*$/m);
});

test("tools are read tools plus the two MCP tools, no write-capable name", () => {
  const names = [...block("tools").matchAll(/^[ \t]*-[ \t]+"?([^"\n]+?)"?[ \t]*$/gm)].map((x) => x[1]);
  assert.deepEqual(names, [
    "read_file", "list_directory", "grep_search", "file_search",
    "@toolmark/toolmark_report", "@toolmark/toolmark_verdicts",
  ]);
  for (const n of names) assert.doesNotMatch(n, /write|shell|exec|delete|rename|relocate|append/i, n);
});

test("rules deny fs_write and shell", () => {
  for (const cap of ["fs_write", "shell"]) {
    const re = new RegExp(`-[ \\t]+capability: ${cap}\\n[ \\t]+match: "\\*"\\n[ \\t]+effect: deny`);
    assert.match(front, re, cap);
  }
  assert.doesNotMatch(front, /effect: allow/);
});

test("resources list the evidence policy", () => {
  assert.match(front, /^[ \t]+-[ \t]+file:\/\/\.kiro\/steering\/evidence-policy\.md$/m);
});

test("body states the duties", () => {
  assert.match(body, /List the Open items/);
  assert.match(body, /Explain each verdict and its reason/);
  assert.match(body, /Say what could not be verified/);
  assert.match(body, /Never call a claim safe or ready/);
  assert.match(body, /Tell the Owner to run `verify`/i);
  assert.match(body, /Do not run `verify`/);
});

test("no .env name and no secret-like value", () => {
  assert.doesNotMatch(text, /\.env\b/i);
  assert.doesNotMatch(text, /(AKIA[0-9A-Z]{12,}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY)/);
});
