import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { parseGaps } from "../src/report/gaps.mjs";
import { terminationStatus, TERMINATION_MARKERS } from "../src/report/termination.mjs";
import { withPositions, summarize } from "../src/report/summary.mjs";
import { buildLines, gapLines } from "./report-arbitraries.mjs";

const BASE = Date.UTC(2026, 10, 30, 0, 0, 0);
const tsAt = (pos) => new Date(BASE + pos * 1000).toISOString();
const entry = (pos, type, payload = {}) => ({ pos, ts: tsAt(pos), trusted: true, type, payload });
const item = (pos, withVerdict, extra = {}) => ({
  pos,
  claim: { claimId: `c-${pos}` },
  verdictPos: withVerdict ? pos + 1 : null,
  openAfterBreak: false,
  ...extra,
});
const gapAt = (pos, reason = "Error EEXIST") =>
  JSON.stringify({ ts: tsAt(pos), event_name: "PostToolUse", reason });
const NO_GAPS = parseGaps(undefined);

// ---- parseGaps examples ----

test("parseGaps: missing file gives present false, no records, 0 unreadable", () => {
  assert.deepEqual(parseGaps(undefined), { present: false, records: [], unreadable: 0 });
  assert.deepEqual(parseGaps(null), { present: false, records: [], unreadable: 0 });
});

test("parseGaps: unreadable file flag", () => {
  const g = parseGaps(undefined, { unreadableFile: true });
  assert.equal(g.unreadableFile, true);
  assert.deepEqual(g.records, []);
  assert.equal(g.unreadable, 0);
});

test("parseGaps: valid records keep order, index and v segments; empty lines skipped; CR trimmed", () => {
  const g = parseGaps([gapAt(3) + "\r", "", "  ", gapAt(1, "X")]);
  assert.equal(g.present, true);
  assert.equal(g.unreadable, 0);
  assert.deepEqual(g.records.map((r) => r.index), [1, 2]);
  assert.deepEqual(g.records[0].ts, ["v", tsAt(3)]);
  assert.equal(g.records[0].rawTs, tsAt(3));
  assert.deepEqual(g.records[1].reason, ["v", "X"]);
  assert.deepEqual(g.records[1].event_name, ["v", "PostToolUse"]);
});

test("parseGaps: malformed lines are counted", () => {
  const good = gapAt(1);
  const g = parseGaps([
    good,
    "{not json",
    "[1,2]",
    "null",
    "42",
    JSON.stringify({ ts: "2026-11-30", event_name: "a", reason: "b" }),
    JSON.stringify({ ts: tsAt(1), event_name: 1, reason: "b" }),
    JSON.stringify({ ts: tsAt(1), event_name: "a" }),
  ]);
  assert.equal(g.records.length, 1);
  assert.equal(g.unreadable, 7);
});

// ---- terminationStatus examples ----

test("markers are empty today", () => {
  assert.deepEqual(TERMINATION_MARKERS, { TERMINATED: [], FAILED: [] });
});

test("COMPLETED: every claim has a verdict and a tree_snapshot follows", () => {
  const entries = [entry(1, "claim"), entry(2, "verdict"), entry(3, "tree_snapshot")];
  const r = terminationStatus([item(1, true)], entries, NO_GAPS);
  assert.equal(r.status, "COMPLETED");
  assert.deepEqual(r.positions, [1, 3]);
});

test("COMPLETED is not returned without a following tree_snapshot (UNKNOWN, empty positions)", () => {
  const entries = [entry(1, "claim"), entry(2, "verdict"), entry(3, "task_success")];
  const r = terminationStatus([item(1, true)], entries, NO_GAPS);
  assert.equal(r.status, "UNKNOWN");
  assert.deepEqual(r.positions, []);
});

test("PARTIAL: one claim with a verdict, one without", () => {
  const entries = [entry(1, "claim"), entry(2, "claim"), entry(3, "verdict")];
  const r = terminationStatus([item(1, true), item(2, false)], entries, NO_GAPS);
  assert.equal(r.status, "PARTIAL");
  assert.deepEqual(r.positions, [1]);
});

test("UNKNOWN: empty group and group with no verdicts", () => {
  assert.equal(terminationStatus([], [], NO_GAPS).status, "UNKNOWN");
  const r = terminationStatus([item(1, false)], [entry(1, "claim")], NO_GAPS);
  assert.equal(r.status, "UNKNOWN");
  assert.deepEqual(r.positions, []);
});

test("claim after a chain break is not COMPLETED", () => {
  const entries = [entry(1, "claim"), entry(2, "verdict"), entry(3, "tree_snapshot")];
  const r = terminationStatus([item(1, true, { openAfterBreak: true })], entries, NO_GAPS);
  assert.notEqual(r.status, "COMPLETED");
});

test("TERMINATED and FAILED are never returned with the shipped markers, even for task_success", () => {
  const entries = [entry(1, "claim"), entry(2, "task_success", { claimId: "c-1" }), entry(3, "terminated", { claimId: "c-1" })];
  const r = terminationStatus([item(1, false)], entries, NO_GAPS);
  assert.ok(!["TERMINATED", "FAILED"].includes(r.status));
});

test("capture_error in the window blocks COMPLETED and PARTIAL", () => {
  const done = [entry(1, "claim"), entry(2, "verdict"), entry(3, "tree_snapshot"), entry(4, "capture_error")];
  const a = terminationStatus([item(1, true)], done, NO_GAPS);
  assert.equal(a.status, "UNKNOWN");
  assert.deepEqual(a.positions, []);
  assert.deepEqual(a.blockedBy, [4]);
  const part = [entry(1, "claim"), entry(2, "claim"), entry(3, "verdict"), entry(4, "capture_error")];
  assert.equal(terminationStatus([item(1, true), item(2, false)], part, NO_GAPS).status, "UNKNOWN");
});

test("capture_error before the earliest claim is outside the window", () => {
  const entries = [entry(1, "capture_error"), entry(2, "claim"), entry(3, "verdict"), entry(4, "tree_snapshot")];
  assert.equal(terminationStatus([item(2, true)], entries, NO_GAPS).status, "COMPLETED");
});

test("gap record in the window blocks COMPLETED and PARTIAL; earlier gap does not", () => {
  const entries = [entry(5, "claim"), entry(6, "verdict"), entry(7, "tree_snapshot")];
  const inside = terminationStatus([item(5, true)], entries, parseGaps([gapAt(9)]));
  assert.equal(inside.status, "UNKNOWN");
  assert.deepEqual(inside.blockedBy, [1]);
  const before = terminationStatus([item(5, true)], entries, parseGaps([gapAt(2)]));
  assert.equal(before.status, "COMPLETED");
  const part = [entry(1, "claim"), entry(2, "claim"), entry(3, "verdict")];
  assert.equal(terminationStatus([item(1, true), item(2, false)], part, parseGaps([gapAt(1)])).status, "UNKNOWN");
});

test("unreadable gap file adds no records and does not block", () => {
  const entries = [entry(1, "claim"), entry(2, "verdict"), entry(3, "tree_snapshot")];
  const r = terminationStatus([item(1, true)], entries, parseGaps(undefined, { unreadableFile: true }));
  assert.equal(r.status, "COMPLETED");
});

test("works with real summarize items (no ts on entries: any gap blocks)", () => {
  const lines = buildLines([
    { kind: "claim", specPath: ".kiro/specs/a/tasks.md", taskId: "1" },
    { kind: "verdict", ref: 0, choice: 0 },
    { kind: "other" },
  ]);
  const s = summarize(withPositions(lines));
  const r = terminationStatus(s.items, withPositions(lines).entries, NO_GAPS);
  assert.equal(r.status, "UNKNOWN");
});

// ---- Property 13 ----

const scenarioArb = fc.record({
  total: fc.integer({ min: 3, max: 25 }),
  claimPos: fc.uniqueArray(fc.integer({ min: 1, max: 25 }), { minLength: 1, maxLength: 5 }),
  verdicts: fc.array(fc.boolean(), { minLength: 5, maxLength: 5 }),
  errors: fc.uniqueArray(fc.integer({ min: 1, max: 25 }), { maxLength: 4 }),
  snaps: fc.uniqueArray(fc.integer({ min: 1, max: 25 }), { maxLength: 4 }),
  gapOffsets: fc.array(fc.integer({ min: -5, max: 30 }), { maxLength: 4 }),
  broken: fc.boolean(),
});

function build(s) {
  const claimPos = s.claimPos.filter((p) => p <= s.total);
  fc.pre(claimPos.length > 0);
  const taken = new Set(claimPos);
  const entries = [];
  for (let p = 1; p <= s.total; p++) {
    if (taken.has(p)) entries.push(entry(p, "claim", { claimId: `c-${p}` }));
    else if (s.errors.includes(p)) entries.push(entry(p, "capture_error"));
    else if (s.snaps.includes(p)) entries.push(entry(p, "tree_snapshot"));
    else entries.push(entry(p, "hook_event"));
  }
  const group = claimPos.map((p, i) => item(p, s.verdicts[i], { openAfterBreak: s.broken && i === 0 }));
  const gaps = parseGaps(s.gapOffsets.map((o) => gapAt(Math.max(0, o))));
  const start = Math.min(...claimPos);
  const errorIn = entries.some((e) => e.type === "capture_error" && e.pos >= start);
  const gapIn = gaps.records.some((g) => g.rawTs >= tsAt(start));
  return { group, entries, gaps, start, errorIn, gapIn, claimPos };
}

test("Property 13: Termination_Status never guesses and never reports COMPLETED across a capture gap", () => {
  fc.assert(
    fc.property(scenarioArb, (s) => {
      const { group, entries, gaps, errorIn, gapIn, claimPos } = build(s);
      const r = terminationStatus(group, entries, gaps);
      assert.ok(!["TERMINATED", "FAILED"].includes(r.status));
      if (errorIn || gapIn) {
        assert.ok(!["COMPLETED", "PARTIAL"].includes(r.status));
        assert.equal(r.status, "UNKNOWN");
      }
      if (r.status === "UNKNOWN") assert.deepEqual(r.positions, []);
      if (r.status === "COMPLETED") {
        const last = Math.max(...claimPos);
        assert.ok(group.every((c) => c.verdictPos !== null && !c.openAfterBreak));
        assert.ok(entries.some((e) => e.type === "tree_snapshot" && e.pos > last));
        assert.ok(!errorIn && !gapIn);
      }
    }),
    { numRuns: 300 },
  );
});

// ---- Property 16 (parseGaps half) ----

test("Property 16: parseGaps never throws, keeps valid records in order and counts every unreadable line", () => {
  fc.assert(
    fc.property(gapLines, fc.array(fc.boolean(), { maxLength: 15 }), (lines, crs) => {
      const withCr = lines.map((l, i) => (crs[i] ? l + "\r" : l));
      const g = parseGaps(withCr);
      const expectedValid = [];
      let expectedBad = 0;
      for (const l of lines) {
        if (l.trim() === "") continue;
        let o;
        try {
          o = JSON.parse(l);
        } catch {
          expectedBad++;
          continue;
        }
        const ok =
          o !== null &&
          typeof o === "object" &&
          !Array.isArray(o) &&
          typeof o.ts === "string" &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(o.ts) &&
          typeof o.event_name === "string" &&
          typeof o.reason === "string";
        if (ok) expectedValid.push(o);
        else expectedBad++;
      }
      assert.equal(g.present, true);
      assert.equal(g.unreadable, expectedBad);
      assert.deepEqual(g.records.map((r) => r.event_name[1]), expectedValid.map((o) => o.event_name));
      assert.deepEqual(g.records.map((r) => r.index), expectedValid.map((_, i) => i + 1));
    }),
    { numRuns: 300 },
  );
});

test("Property 16: parseGaps never throws for arbitrary input", () => {
  fc.assert(
    fc.property(fc.oneof(fc.anything(), fc.array(fc.anything())), (x) => {
      const g = parseGaps(x);
      assert.ok(Array.isArray(g.records));
      assert.equal(typeof g.unreadable, "number");
    }),
    { numRuns: 200 },
  );
});
