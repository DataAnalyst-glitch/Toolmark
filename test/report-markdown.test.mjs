import test from "node:test";
import assert from "node:assert/strict";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";
import { buildModel } from "../src/report/model.mjs";
import { renderMarkdown } from "../src/report/markdown.mjs";
import { extractFactsMd, factKey, MD_LAYOUT, FACTS, openItemSegs } from "../src/report/facts.mjs";
import { parseGaps } from "../src/report/gaps.mjs";
import { T, oneLine } from "../src/report/text.mjs";

const BASE = Date.UTC(2026, 10, 30, 0, 0, 0);
const tsAt = (pos) => new Date(BASE + pos * 1000).toISOString();
function mk(rows) {
  let prev = GENESIS;
  return rows.map((r, i) => {
    const e = buildEntry(i + 1, tsAt(i + 1), r.type, r.payload, prev);
    prev = e.hash;
    return serializeEntry(e);
  });
}
const SPEC = ".kiro/specs/demo/tasks.md";
const claim = (id, taskId, extra = {}) => ({
  type: "claim",
  payload: { claimId: id, specPath: SPEC, taskId, taskText: `task ${taskId}`, surface: "IDE", surfaceBasis: "observed", baselineSha: "abc123", seqAtTick: 0, ...extra },
});
const finding = (id) => ({
  type: "finding",
  payload: { evidenceId: `e-${id}`, claimId: id, argv: ["node", "--test"], exitCode: 1, durationMs: 9, testsChanged: [{ status: "M", path: "test/a.test.mjs" }] },
});
const verdict = (id, word, evidence, extra = {}) => ({
  type: "verdict",
  payload: { claimId: id, verdict: word, reasonCode: null, reasonText: `why ${word}`, evidence, ...extra },
});

const FIXTURE = [
  claim("c1", "1"),
  finding("c1"),
  verdict("c1", "PROVEN", ["e-c1"], { reasonText: "exit 1 <b>x</b> | y" }),
  claim("c2", "2"),
  verdict("c2", "NOT_PROVEN", "no evidence exists"),
  claim("c3", "3"),
  finding("c3"),
  verdict("c3", "CONTRADICTED", ["e-c3"]),
  claim("c4", "4"),
  verdict("c4", "UNKNOWN", "no evidence exists", { reasonCode: "NO_VERIFIER" }),
  claim("c5", "3"), // supersedes c3
  { type: "tree_snapshot", payload: { fingerprint: "f".repeat(40) } },
];
const render = (rows, gaps = null) => renderMarkdown(buildModel(mk(rows), null, gaps));

test("heading order and the first line", () => {
  const md = render(FIXTURE);
  assert.match(md.split("\n")[0], /^# Not verified: \d+ of 4 claims are open items\. Verification coverage \d+ of 4 tasks\.$/);
  const heads = md.split("\n").filter((l) => /^#{2,3} /.test(l)).map((l) => l.replace(/^#+ /, ""));
  const expected = [
    "Summary",
    ...[1, 2, 3, 4].flatMap((n) => [`Case file ${n}`, "Cause of verdict", "Examination", "Claim history"]),
    "Coverage",
    "Termination status",
    "Capture gaps",
    "Open items",
    "What this report does not show",
    "Pull request line",
  ];
  assert.deepEqual(heads.slice(0, 1 + 16), expected.slice(0, 17));
  assert.deepEqual(heads.slice(-6), expected.slice(-6));
});

test("each Verdict word is present and the file has no CR, marker or raw tag", () => {
  const md = render(FIXTURE);
  for (const w of ["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"]) assert.ok(md.includes(w), w);
  assert.ok(!md.includes("\r"));
  assert.ok(!md.includes("<!--"));
  assert.ok(md.includes("exit 1 \\<b\\>x\\</b\\> \\| y"));
  assert.ok(md.includes("`" + "f".repeat(40) + "`"));
  assert.ok(md.includes("Claim history"));
  assert.ok(md.includes("claim 2 for task "));
});

test("Open items bullets equal the oneLine text; PR line is in a fence", () => {
  const model = buildModel(mk(FIXTURE), null, null);
  const md = renderMarkdown(model);
  const section = md.split("## Open items\n")[1].split("\n## ")[0];
  const bullets = section.split("\n").filter((l) => l.startsWith("- "));
  assert.equal(bullets.length, model.summary.n);
  const facts = extractFactsMd(md);
  for (const item of model.summary.open) {
    const c = model.cases[item.caseNumber - 1];
    const text = oneLine(openItemSegs(c, item));
    assert.ok(facts.has(factKey("openItem", String(item.caseNumber), text)), text);
  }
  const line = T.openItemsLine(model.summary.n, model.summary.counts, model.headHash);
  assert.ok(md.includes("```text\n" + line + "\n```"));
  assert.ok(facts.has(factKey("openItemsLine", "root", line)));
});

test("broken chain: break line and after-break labels", () => {
  const lines = mk(FIXTURE);
  lines[3] = lines[3].replace("c2", "cX");
  const md = renderMarkdown(buildModel(lines, null, null));
  assert.ok(md.includes("Ledger chain broken at seq "));
  assert.ok(md.includes(T.afterBreak));
  assert.ok(md.includes(T.beforeBreak));
});

test("zero-config text and unreadable gap lines", () => {
  const rows = [claim("a", "1"), verdict("a", "UNKNOWN", "no evidence exists", { reasonCode: "NO_VERIFIER" })];
  const gaps = parseGaps(['{"ts":"2026-11-30T00:00:00.500Z","event_name":"Stop","reason":"x@y.z"}', "garbage", ""]);
  const md = render(rows, gaps);
  assert.ok(md.includes("coverage 0 of 1: no verifier configured"));
  assert.ok(md.includes("from gaps.jsonl (not chain-checked)"));
  assert.ok(md.includes("1 unreadable gap lines"));
  assert.ok(md.includes("`x@y.z`"));
});

test("empty Ledger: no claims recorded, no cards", () => {
  const md = renderMarkdown(buildModel([], null, null));
  assert.ok(md.includes("no claims recorded"));
  assert.ok(!/^## Case file/m.test(md));
  assert.ok(md.includes("verification coverage 0 of 0 tasks"));
  assert.ok(md.includes(T.noEntries));
  assert.ok(md.includes(T.gapsAbsent));
  assert.ok(!md.includes("\r"));
});

test("extractFactsMd returns the expected keys for one small model", () => {
  const rows = [claim("c1", "1"), finding("c1"), verdict("c1", "CONTRADICTED", ["e-c1"], { reasonCode: "X" })];
  const model = buildModel(mk(rows), null, null);
  const facts = extractFactsMd(renderMarkdown(model));
  const has = (k, s, val) => assert.ok(facts.has(factKey(k, s, val)), `${k} ${s} ${val}`);
  has("claimId", "1", "c1");
  has("specPath", "1", SPEC);
  has("verdict", "1", "CONTRADICTED");
  has("reasonCode", "1", "X");
  has("reasonText", "1", "why CONTRADICTED");
  has("evidenceId", "1", "e-c1");
  has("command", "1", "node --test");
  has("exitCode", "1", "1");
  has("durationMs", "1", "9");
  has("baselineSha", "1", "abc123");
  has("treeFingerprint", "1", T.noSnapshot);
  has("testsChanged", "1", "recorded at verify time: test/a.test.mjs (M)");
  has("headHash", "root", model.headHash);
  has("surfaceRowStatus", "IDE/Task hook", T.notTested);
  has("terminationStatus", "IDE", "UNKNOWN: no event recorded");
  for (const k of new Set([...facts].map((s) => s.split("\u0000")[0]))) assert.ok(FACTS.includes(k), k);
  assert.equal(MD_LAYOUT.caseRows["Claim id"], "claimId");
});
