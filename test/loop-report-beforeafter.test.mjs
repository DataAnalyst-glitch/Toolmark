import test from "node:test";
import assert from "node:assert/strict";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";
import { buildModel } from "../src/report/model.mjs";
import { renderMarkdown } from "../src/report/markdown.mjs";
import { renderHtml } from "../src/report/html.mjs";
import { extractFactsMd, extractFactsHtml, factKey, FACTS } from "../src/report/facts.mjs";
import { openItemsLine } from "../src/report/summary.mjs";
import { REASONS } from "../src/beforeafter.mjs";
import { T, FORBIDDEN_WORDS, NAMED_RESTRICTIONS } from "../src/report/text.mjs";

const BASE = Date.UTC(2026, 10, 30, 0, 0, 0);
function mk(rows) {
  let prev = GENESIS;
  return rows.map((r, i) => {
    const e = buildEntry(i + 1, new Date(BASE + (i + 1) * 1000).toISOString(), r.type, r.payload, prev);
    prev = e.hash;
    return serializeEntry(e);
  });
}
const SPEC = ".kiro/specs/demo/tasks.md";
const claim = (id, taskId) => ({
  type: "claim",
  payload: { claimId: id, specPath: SPEC, taskId, taskText: `task ${taskId}`, surface: "IDE", surfaceBasis: "observed", baselineSha: "abc123", seqAtTick: 0 },
});
const finding = (id, extra = {}) => ({
  type: "finding",
  payload: { evidenceId: `e-${id}`, claimId: id, argv: ["node", "--test"], exitCode: 0, durationMs: 9, testsChanged: [], ...extra },
});
const verdict = (id, word, evidence) => ({
  type: "verdict",
  payload: { claimId: id, verdict: word, reasonCode: null, reasonText: `why ${word}`, evidence },
});
const rowsWith = (extra) => [claim("c1", "1"), finding("c1", extra), verdict("c1", "PROVEN", ["e-c1"])];
const both = (rows) => {
  const model = buildModel(mk(rows), null, null);
  return { model, md: renderMarkdown(model), html: renderHtml(model) };
};
const baValues = (set) => [...set].filter((k) => k.startsWith("beforeAfter\u0000")).map((k) => k.split("\u0000")[2]);

const CASES = [
  [{ beforeAfter: "fail_to_pass" }, T.baFailPass],
  [{ beforeAfter: "pass_to_pass" }, T.baPassPass],
  [{ beforeAfter: "not_run", beforeAfterReason: "timeout" }, T.baNotRun(T.baReasons.timeout)],
  [{ beforeAfter: "not_run", beforeAfterReason: "odd_code" }, T.baNotRun("odd_code")],
  [{ beforeAfter: "weird" }, "weird"],
  [{}, T.notApplicable],
];

for (const [extra, text] of CASES) {
  test(`renders "${text}" in both files with the same fact`, () => {
    const { md, html } = both(rowsWith(extra));
    const m = extractFactsMd(md);
    const h = extractFactsHtml(html);
    assert.ok(m.has(factKey("beforeAfter", "1", text)), "md");
    assert.ok(h.has(factKey("beforeAfter", "1", text)), "html");
    assert.deepEqual(baValues(m), baValues(h));
    assert.ok(md.includes(T.rowBeforeAfter));
  });
}

test("no verifier claim (no finding) shows not applicable", () => {
  const { md, html } = both([claim("c1", "1"), verdict("c1", "UNKNOWN", "no evidence exists")]);
  assert.ok(extractFactsMd(md).has(factKey("beforeAfter", "1", T.notApplicable)));
  assert.ok(extractFactsHtml(html).has(factKey("beforeAfter", "1", T.notApplicable)));
});

test("T-file style finding (no annotation field) shows not applicable", () => {
  const { model } = both([claim("c1", "1"), { type: "finding", payload: { evidenceId: "e-c1", claimId: "c1", file: "a.txt" } }, verdict("c1", "PROVEN", ["e-c1"])]);
  assert.deepEqual(model.cases[0].beforeAfter, { kind: "na" });
});

test("verdicts, counts, Open item total and PR line equal a ledger without the field", () => {
  const plain = buildModel(mk(rowsWith({})), null, null);
  for (const [extra] of CASES) {
    const m = buildModel(mk(rowsWith(extra)), null, null);
    assert.deepEqual(m.cases.map((c) => [c.verdict, c.reasonCode]), plain.cases.map((c) => [c.verdict, c.reasonCode]));
    assert.deepEqual(m.summary.counts, plain.summary.counts);
    assert.equal(m.summary.n, plain.summary.n);
    assert.equal(openItemsLine(m.summary, "h"), openItemsLine(plain.summary, "h"));
  }
});

test("FACTS lists beforeAfter", () => {
  assert.ok(FACTS.includes("beforeAfter"));
});

test("new Fixed_Text has no forbidden word and a text for every reason code", () => {
  const texts = [T.rowBeforeAfter, T.baFailPass, T.baPassPass, T.baNotRun("x"), T.notApplicable];
  for (const code of Object.values(REASONS)) {
    assert.equal(typeof T.baReasons[code], "string", code);
    texts.push(T.baReasons[code]);
  }
  assert.equal(Object.keys(T.baReasons).length, Object.keys(REASONS).length);
  for (const s of texts) {
    assert.ok(!FORBIDDEN_WORDS.test(s), s);
    assert.ok(!NAMED_RESTRICTIONS.test(s), s);
  }
});
