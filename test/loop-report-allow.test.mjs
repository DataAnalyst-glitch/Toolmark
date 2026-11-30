import test from "node:test";
import assert from "node:assert/strict";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";
import { buildModel } from "../src/report/model.mjs";
import { renderMarkdown } from "../src/report/markdown.mjs";
import { renderHtml } from "../src/report/html.mjs";
import { extractFactsMd, extractFactsHtml } from "../src/report/facts.mjs";
import { openItemsLine } from "../src/report/summary.mjs";
import { T, FORBIDDEN_WORDS, NAMED_RESTRICTIONS } from "../src/report/text.mjs";

const BASE = Date.UTC(2026, 11, 1, 0, 0, 0);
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
const finding = (id) => ({
  type: "finding",
  payload: { evidenceId: `e-${id}`, claimId: id, argv: ["node", "--test"], exitCode: 1, durationMs: 9, testsChanged: [] },
});
const verdict = (id, word, evidence) => ({
  type: "verdict",
  payload: { claimId: id, verdict: word, reasonCode: null, reasonText: `why ${word}`, evidence },
});
const allow = (id) => ({ type: "owner_allow", payload: { claimId: id, taskId: "1", specPath: SPEC, evidenceId: `e-${id}` } });

const BASE_ROWS = [claim("c1", "1"), finding("c1"), verdict("c1", "CONTRADICTED", ["e-c1"]), claim("c2", "2"), verdict("c2", "UNKNOWN", "no evidence exists")];
const WITH_ALLOW = [...BASE_ROWS, allow("c1")];

const both = (rows) => {
  const model = buildModel(mk(rows), null, null);
  return { model, md: renderMarkdown(model), html: renderHtml(model) };
};
const openFacts = (set) => [...set].filter((k) => k.startsWith("openItem\u0000")).sort();

test("the Evidence_Trail lists the owner_allow entry with position and time", () => {
  const { model, md, html } = both(WITH_ALLOW);
  const t = model.cases[0].evidenceTrail.find((e) => e.type === "owner_allow");
  assert.ok(t);
  assert.equal(t.pos, 6);
  assert.equal(t.ts, new Date(BASE + 6 * 1000).toISOString());
  const trailRows = (set) => [...set].filter((k) => k.startsWith("evidenceTrailItem\u0000") && k.includes("owner_allow"));
  for (const facts of [extractFactsMd(md), extractFactsHtml(html)]) {
    const rows = trailRows(facts);
    assert.equal(rows.length, 1);
    assert.ok(rows[0].includes(`6 ${t.ts} owner_allow`), rows[0]);
  }
  assert.equal(trailRows(extractFactsMd(both(BASE_ROWS).md)).length, 0);
});

test("the allowed Open item carries the suffix in both files with the same fact", () => {
  const { model, md, html } = both(WITH_ALLOW);
  assert.equal(model.summary.items[0].allowed, true);
  assert.equal(model.summary.items[1].allowed, false);
  const m = openFacts(extractFactsMd(md));
  const h = openFacts(extractFactsHtml(html));
  assert.deepEqual(m, h);
  assert.equal(m.length, 2);
  assert.ok(m.filter((k) => k.endsWith(T.openItemAllowed)).length === 1);
  assert.ok(m.find((k) => k.split("\u0000")[1] === "1").endsWith(T.openItemAllowed));
  const without = openFacts(extractFactsMd(both(BASE_ROWS).md));
  assert.ok(without.every((k) => !k.includes(T.openItemAllowed)));
});

test("verdict, counts, Open item total and PR line are unchanged by the allow", () => {
  const a = buildModel(mk(BASE_ROWS), null, null);
  const b = buildModel(mk(WITH_ALLOW), null, null);
  assert.deepEqual(b.cases.map((c) => [c.verdict, c.reasonCode]), a.cases.map((c) => [c.verdict, c.reasonCode]));
  assert.equal(b.cases[0].verdict, "CONTRADICTED");
  assert.deepEqual(b.summary.counts, a.summary.counts);
  assert.equal(b.summary.n, a.summary.n);
  assert.equal(b.summary.n, 2);
  assert.equal(openItemsLine(b.summary, "h"), openItemsLine(a.summary, "h"));
});

test("an owner_allow for another claim id does not mark this item", () => {
  const { model } = both([...BASE_ROWS, allow("c2")]);
  assert.equal(model.summary.items[0].allowed, false);
  assert.equal(model.summary.items[1].allowed, true);
});

test("new Fixed_Text has no forbidden word", () => {
  assert.ok(!FORBIDDEN_WORDS.test(T.openItemAllowed));
  assert.ok(!NAMED_RESTRICTIONS.test(T.openItemAllowed));
});
