import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  withPositions,
  currentClaims,
  summarize,
  nextStep,
  openItemsLine,
  verifySummaryLine,
  VERDICTS,
  REASON_CODES,
} from "../src/report/summary.mjs";
import { T, FORBIDDEN_WORDS } from "../src/report/text.mjs";
import { buildLines, ledgerLines, brokenLedger, SPECS, TASK_IDS } from "./report-arbitraries.mjs";

const claim = (specPath, taskId) => ({ kind: "claim", specPath, taskId });
const verdict = (ref, choice) => ({ kind: "verdict", ref, choice });
// choice indexes: 0 PROVEN, 1 NOT_PROVEN, 2 CONTRADICTED, 3 NO_VERIFIER, 4 CAPTURE_INCOMPLETE, 5 SURFACE_UNSUPPORTED
const sum = (ops) => summarize(withPositions(buildLines(ops)));
const A = SPECS[0];
const B = SPECS[1];

test("constants list the four verdicts and three reason codes", () => {
  assert.deepEqual([...VERDICTS], ["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"]);
  assert.deepEqual([...REASON_CODES], ["NO_VERIFIER", "CAPTURE_INCOMPLETE", "SURFACE_UNSUPPORTED"]);
});

test("next step: one example per table row", () => {
  const rows = [
    [[claim(A, "1")], T.nextSteps.noVerdict],
    [[claim(A, "1"), verdict(0, 2)], T.nextSteps.contradicted],
    [[claim(A, "1"), verdict(0, 3)], T.nextSteps.noVerifier],
    [[claim(A, "1"), verdict(0, 5)], T.nextSteps.surfaceUnsupported],
    [[claim(A, "1"), verdict(0, 4)], T.nextSteps.captureIncomplete],
    [[claim(A, "1"), verdict(0, 1)], T.nextSteps.notProven],
  ];
  for (const [ops, expected] of rows) {
    const s = sum(ops);
    assert.equal(s.n, 1);
    assert.equal(nextStep(s.open[0]), expected);
  }
  // PROVEN after a break
  const lines = buildLines([claim(A, "1"), verdict(0, 0)]);
  const e = JSON.parse(lines[0]);
  e.hash = "a".repeat(64);
  lines[0] = JSON.stringify(e);
  const s = summarize(withPositions(lines));
  assert.equal(nextStep(s.open[0]), T.nextSteps.afterBreak);
  assert.match(T.nextSteps.afterBreak, /ledger-verify/);
});

test("nextStep is null for an item that is not open", () => {
  const s = sum([claim(A, "1"), verdict(0, 0)]);
  assert.equal(s.n, 0);
  assert.equal(nextStep(s.items[0]), null);
});

test("same taskId in two specs gives two Current_Claims", () => {
  const s = sum([claim(A, "1.1"), claim(B, "1.1")]);
  assert.equal(s.m, 2);
  assert.equal(s.n, 2);
  assert.deepEqual(s.items.map((i) => i.caseNumber), [1, 2]);
});

test("a later claim for the same task replaces the earlier one", () => {
  const s = sum([claim(A, "1"), verdict(0, 2), claim(A, "1"), verdict(1, 0)]);
  assert.equal(s.m, 1);
  assert.equal(s.items[0].history.length, 1);
  assert.equal(s.n, 0);
  assert.equal(s.counts.PROVEN, 1);
});

test("PROVEN claim after a break is an Open_Item", () => {
  const lines = buildLines([claim(A, "1"), claim(A, "2"), verdict(0, 0), verdict(1, 0)]);
  const e = JSON.parse(lines[2]);
  e.hash = "b".repeat(64);
  lines[2] = JSON.stringify(e);
  const p = withPositions(lines);
  assert.equal(p.intact, false);
  assert.equal(p.firstBrokenSeq, 3);
  const s = summarize(p);
  assert.equal(s.counts.PROVEN, 2);
  // claim at pos 1 has its verdict at pos 3 (>= break): open. claim at pos 2 has its verdict at pos 4: open.
  assert.equal(s.n, 2);
  assert.equal(s.open.length, s.n);
});

test("positions, not stored seq, decide trust", () => {
  const lines = buildLines([claim(A, "1"), claim(A, "2")]);
  const e = JSON.parse(lines[1]);
  e.seq = 1;
  lines[1] = JSON.stringify(e);
  const p = withPositions(lines);
  assert.equal(p.firstBrokenSeq, 2);
  assert.deepEqual(p.entries.map((x) => [x.pos, x.trusted]), [[1, true], [2, false]]);
});

test("zero-config claims give UNKNOWN NO_VERIFIER with 'add a verifier'", () => {
  const s = sum([claim(A, "1"), verdict(0, 3), claim(A, "2"), verdict(1, 3)]);
  assert.equal(s.counts.UNKNOWN, 2);
  assert.equal(s.n, 2);
  for (const it of s.open) {
    assert.equal(it.reasonCode, "NO_VERIFIER");
    assert.match(nextStep(it), /add a verifier/);
  }
});

test("a claim without a verdict counts as UNKNOWN", () => {
  const s = sum([claim(A, "1")]);
  assert.equal(s.counts.UNKNOWN, 1);
  assert.equal(s.items[0].verdict, null);
});

test("Open_Items_Line has the four counts and the head hash", () => {
  const p = withPositions(buildLines([claim(A, "1"), verdict(0, 2), claim(A, "2")]));
  const line = openItemsLine(summarize(p));
  assert.match(line, /^Open items before merge: 2 /);
  for (const w of ["PROVEN=0", "NOT_PROVEN=0", "CONTRADICTED=1", "UNKNOWN=1"]) assert.ok(line.includes(w), w);
  assert.ok(line.endsWith(`head ${p.headHash}`));
});

test("'Open items before merge: 0' has no forbidden word", () => {
  const p = withPositions(buildLines([claim(A, "1"), verdict(0, 0)]));
  const s = summarize(p);
  const { line, hint } = verifySummaryLine(s);
  assert.match(line, /^Open items before merge: 0 /);
  assert.ok(!FORBIDDEN_WORDS.test(line));
  assert.ok(!FORBIDDEN_WORDS.test(hint));
});

test("verifySummaryLine hint names the first open item's step", () => {
  const s = sum([claim(A, "1"), verdict(0, 0), claim(A, "2"), verdict(1, 2)]);
  assert.match(verifySummaryLine(s).hint, /fix the failure and run verify/);
});

test("empty ledger", () => {
  const s = summarize(withPositions([]));
  assert.equal(s.m, 0);
  assert.equal(s.n, 0);
});

// ---- independent model for the properties (reads the lines directly) ----
function model(lines, brokenPos) {
  const rows = lines.map((l, i) => ({ pos: i + 1, ...JSON.parse(l) }));
  const cur = new Map();
  for (const r of rows) if (r.type === "claim") cur.set(`${r.payload.specPath}|${r.payload.taskId}`, r);
  const out = [];
  for (const [, c] of cur) {
    let v = null;
    for (const r of rows) if (r.type === "verdict" && r.payload.claimId === c.payload.claimId) v = r;
    out.push({ c, v });
  }
  out.sort((a, b) => a.c.pos - b.c.pos);
  let n = 0;
  for (const { c, v } of out) {
    const after = brokenPos != null && (c.pos >= brokenPos || (v && v.pos >= brokenPos));
    if (v === null || v.payload.verdict !== "PROVEN" || after) n++;
  }
  return { out, n };
}

test("Property 3: Open_Items count is consistent (intact chain)", () => {
  fc.assert(
    fc.property(ledgerLines, (lines) => {
      const s = summarize(withPositions(lines));
      const m = model(lines, null);
      assert.equal(s.n, m.n);
      assert.equal(s.open.length, s.n);
      assert.equal(s.counts.PROVEN + s.counts.NOT_PROVEN + s.counts.CONTRADICTED + s.counts.UNKNOWN, s.m);
      assert.equal(s.m, m.out.length);
      assert.match(openItemsLine(s), new RegExp(`^Open items before merge: ${s.n} `));
    }),
    { numRuns: 100 },
  );
});

test("Property 3: Open_Items count is consistent (broken chain)", () => {
  fc.assert(
    fc.property(brokenLedger, ({ lines, brokenPos }) => {
      const p = withPositions(lines);
      assert.equal(p.firstBrokenSeq, brokenPos);
      for (const e of p.entries) assert.equal(e.trusted, e.pos < brokenPos);
      const s = summarize(p);
      const m = model(lines, brokenPos);
      assert.equal(s.n, m.n);
      assert.equal(s.counts.PROVEN + s.counts.NOT_PROVEN + s.counts.CONTRADICTED + s.counts.UNKNOWN, s.m);
    }),
    { numRuns: 100 },
  );
});

test("Property 3: same taskId under two specs is counted per Task_Key", () => {
  fc.assert(
    fc.property(fc.constantFrom(...TASK_IDS), fc.nat(5), fc.nat(5), (taskId, c1, c2) => {
      const s = sum([claim(A, taskId), claim(B, taskId), verdict(0, c1), verdict(1, c2)]);
      assert.equal(s.m, 2);
      assert.equal(s.counts.PROVEN + s.counts.NOT_PROVEN + s.counts.CONTRADICTED + s.counts.UNKNOWN, 2);
    }),
    { numRuns: 50 },
  );
});

test("Property 10: Current_Claim selection and case numbering", () => {
  fc.assert(
    fc.property(ledgerLines, (lines) => {
      const p = withPositions(lines);
      const groups = currentClaims(p.entries);
      const s = summarize(p);
      const rows = lines.map((l, i) => ({ pos: i + 1, ...JSON.parse(l) })).filter((r) => r.type === "claim");
      const keys = new Set(rows.map((r) => `${r.payload.specPath}\u0000${r.payload.taskId}`));
      assert.equal(groups.size, keys.size);
      for (const [k, g] of groups) {
        const same = rows.filter((r) => `${r.payload.specPath}\u0000${r.payload.taskId}` === k).map((r) => r.pos);
        assert.equal(g.claim.pos, Math.max(...same));
        assert.deepEqual(g.history.map((h) => h.pos), same.filter((x) => x !== g.claim.pos));
      }
      assert.deepEqual(s.items.map((i) => i.caseNumber), s.items.map((_, i) => i + 1));
      const poss = s.items.map((i) => i.pos);
      assert.deepEqual(poss, [...poss].sort((a, b) => a - b));
      assert.equal(new Set(poss).size, poss.length);
    }),
    { numRuns: 100 },
  );
});
