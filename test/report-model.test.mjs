import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";
import { buildModel, buildCase, linkEntriesForClaim } from "../src/report/model.mjs";
import { withPositions, summarize } from "../src/report/summary.mjs";
import { parseGaps } from "../src/report/gaps.mjs";
import { T } from "../src/report/text.mjs";
import { buildLines, SPECS, ledgerLines, brokenLedger } from "./report-arbitraries.mjs";

const BASE = Date.UTC(2026, 10, 30, 0, 0, 0);
const tsAt = (pos) => new Date(BASE + pos * 1000).toISOString();

/** Serialize plain { type, payload } rows into a valid Ledger (ts = base + pos seconds). */
function mk(rows) {
  let prev = GENESIS;
  return rows.map((r, i) => {
    const e = buildEntry(i + 1, r.ts ?? tsAt(i + 1), r.type, r.payload, prev);
    prev = e.hash;
    return serializeEntry(e);
  });
}

const SPEC = SPECS[0];
const claimRow = (id, taskId = "1", extra = {}) => ({
  type: "claim",
  payload: { claimId: id, specPath: SPEC, taskId, taskText: `task ${taskId}`, surface: "IDE", surfaceBasis: "observed", baselineSha: "abc", seqAtTick: 0, ...extra },
});
const finding = (claimId, extra = {}) => ({
  type: "finding",
  payload: { evidenceId: `e-${claimId}-run`, claimId, result: "pass", argv: ["node", "--test"], exitCode: 0, durationMs: 12, ...extra },
});
const verdictRow = (claimId, verdict, evidence = "no evidence exists", extra = {}) => ({
  type: "verdict",
  payload: { claimId, taskId: "1", verdict, reasonCode: null, reasonText: "because", evidence, ...extra },
});
const model = (rows, gaps = null) => buildModel(mk(rows), null, gaps);

test("verbatim copy of verdict, reason and evidence ids; run data from the linked finding", () => {
  const m = model([
    claimRow("c-0-1"),
    finding("c-0-1"),
    verdictRow("c-0-1", "CONTRADICTED", ["e-c-0-1-run"], { reasonCode: "X_CODE", reasonText: "exit 1 <b>" }),
  ]);
  const c = m.cases[0];
  assert.equal(c.verdict, "CONTRADICTED");
  assert.equal(c.reasonCode, "X_CODE");
  assert.deepEqual(c.reasonTextSeg, [["v", "exit 1 <b>"]]);
  assert.deepEqual(c.evidenceIds, ["e-c-0-1-run"]);
  assert.deepEqual(c.run.argvSeg, [["v", "node --test"]]);
  assert.equal(c.run.exitCode, 0);
  assert.equal(c.run.durationMs, 12);
  assert.deepEqual(c.taskTextSeg, [["v", "task 1"]]);
  assert.equal(c.baselineSha, "abc");
  assert.equal(c.surface, "IDE");
  assert.equal(c.surfaceInferred, false);
});

test("absent run values show as not recorded; no evidence gives run null", () => {
  const m = model([
    claimRow("c-0-1", "1", { surfaceBasis: "inferred" }),
    finding("c-0-1", { argv: undefined, exitCode: null, durationMs: null }),
    verdictRow("c-0-1", "UNKNOWN", ["e-c-0-1-run"], { reasonCode: "CAPTURE_INCOMPLETE" }),
    claimRow("c-0-2", "2"),
    verdictRow("c-0-2", "UNKNOWN", "no evidence exists", { reasonCode: "NO_VERIFIER" }),
  ].map((r) => JSON.parse(JSON.stringify(r))));
  assert.deepEqual(m.cases[0].run, { argvSeg: [["f", T.notRecorded]], exitCode: T.notRecorded, durationMs: T.notRecorded });
  assert.equal(m.cases[0].surfaceInferred, true);
  assert.equal(m.cases[1].run, null);
  assert.equal(m.cases[1].evidenceIds, T.noEvidence);
  assert.equal(m.cases[1].testsChanged, null);
});

test("empty Ledger: no cases, head hash of 64 zeros", () => {
  const m = buildModel([], null, null);
  assert.deepEqual(m.cases, []);
  assert.equal(m.headHash, "0".repeat(64));
  assert.equal(m.intact, true);
  assert.equal(m.entryCount, 0);
  assert.equal(m.generatedAtTs, null);
  assert.equal(m.summary.m, 0);
});

test("broken chain flags are carried and later cases are marked", () => {
  const lines = mk([claimRow("c-0-1"), verdictRow("c-0-1", "PROVEN"), claimRow("c-0-2", "2"), verdictRow("c-0-2", "PROVEN")]);
  const e = JSON.parse(lines[2]);
  e.hash = "a".repeat(64);
  lines[2] = JSON.stringify(e);
  const m = buildModel(lines, null, null);
  assert.equal(m.intact, false);
  assert.equal(m.firstBrokenSeq, 3);
  assert.deepEqual(m.cases.map((c) => c.openAfterBreak), [false, true]);
  assert.equal(m.summary.n, 1);
});

test("unknown entry type naming the claim stays in the trail under its type name", () => {
  const m = model([claimRow("c-0-1"), { type: "gate_block", payload: { claimId: "c-0-1", why: "x" } }, verdictRow("c-0-1", "PROVEN")]);
  assert.deepEqual(m.cases[0].evidenceTrail.map((t) => [t.pos, t.type]), [[1, "claim"], [2, "gate_block"], [3, "verdict"]]);
  assert.equal(m.cases[0].evidenceTrail[1].ts, tsAt(2));
});

test("the hook_event that carried the tick is in the trail; run_not_approved is matched by claimIds", () => {
  const m = model([
    { type: "hook_event", payload: { event_name: "PostToolUse" } },
    claimRow("c-1-1", "1", { seqAtTick: 1 }),
    { type: "run_not_approved", payload: { claimIds: ["c-1-1", "other"], reason: "r" } },
    { type: "tree_snapshot", payload: { fingerprint: "fp1" } },
  ]);
  assert.deepEqual(m.cases[0].evidenceTrail.map((t) => t.type), ["hook_event", "claim", "run_not_approved", "tree_snapshot"]);
  assert.equal(m.cases[0].treeFingerprint, "fp1");
});

test("tree fingerprint: first snapshot after the claim, else 'no snapshot recorded'", () => {
  const m = model([
    { type: "tree_snapshot", payload: { fingerprint: "before" } },
    claimRow("c-1-1"),
    { type: "tree_snapshot", payload: { fingerprint: "after1" } },
    { type: "tree_snapshot", payload: { fingerprint: "after2" } },
    claimRow("c-5-2", "2"),
  ]);
  assert.equal(m.cases[0].treeFingerprint, "after1");
  assert.equal(m.cases[1].treeFingerprint, T.noSnapshot);
});

test("testsChanged renders as list, missing, or null with reason", () => {
  const withField = (extra, drop = false) => {
    const f = finding("c-0-1", extra);
    if (drop) delete f.payload.testsChanged;
    return model([claimRow("c-0-1"), f, verdictRow("c-0-1", "PROVEN", ["e-c-0-1-run"])]).cases[0].testsChanged;
  };
  const list = withField({ testsChanged: [{ status: "M", path: "test/a.test.mjs" }, { status: "D", path: "test/b.test.mjs" }] });
  assert.equal(list.kind, "list");
  assert.deepEqual(list.pathsSegs[0], [["v", "test/a.test.mjs"], ["f", " ("], ["v", "M"], ["f", ")"]]);
  assert.deepEqual(list.pathsSegs[1][2], ["f", T.deletedLabel]);
  assert.deepEqual(withField({ testsChanged: [] }), { kind: "list", pathsSegs: [] });
  assert.deepEqual(withField({}, true), { kind: "missing" });
  assert.deepEqual(withField({ testsChanged: null, testsChangedReason: "git could not report" }), {
    kind: "null",
    reasonSeg: [["v", "git could not report"]],
  });
});

test("superseded then PROVEN: current claim PROVEN, history keeps the CONTRADICTED one", () => {
  const m = model([
    claimRow("c-0-1"),
    verdictRow("c-0-1", "CONTRADICTED"),
    claimRow("c-3-1"),
    verdictRow("c-3-1", "PROVEN"),
  ]);
  assert.equal(m.cases.length, 1);
  assert.equal(m.cases[0].claimId, "c-3-1");
  assert.equal(m.cases[0].verdict, "PROVEN");
  assert.deepEqual(m.cases[0].claimHistory, [{ claimId: "c-0-1", verdict: "CONTRADICTED", ts: tsAt(1), ordinal: 1 }]);
  assert.equal(m.summary.n, 0);
});

test("a [REDACTED] value is carried unchanged", () => {
  const m = model([claimRow("c-0-1", "1", { taskText: "[REDACTED]" }), verdictRow("c-0-1", "PROVEN", "no evidence exists", { reasonText: "[REDACTED]" })]);
  assert.deepEqual(m.cases[0].taskTextSeg, [["v", "[REDACTED]"]]);
  assert.deepEqual(m.cases[0].reasonTextSeg, [["v", "[REDACTED]"]]);
});

test("an old gap record does not block COMPLETED; a newer one does", () => {
  const rows = [claimRow("c-0-1"), verdictRow("c-0-1", "PROVEN"), { type: "tree_snapshot", payload: { fingerprint: "fp" } }];
  const gapAt = (pos) => JSON.stringify({ ts: tsAt(pos), event_name: "PostToolUse", reason: "Error EEXIST" });
  const old = model([{ ...rows[0], ts: tsAt(10) }, { ...rows[1], ts: tsAt(11) }, { ...rows[2], ts: tsAt(12) }], parseGaps([gapAt(2)]));
  assert.equal(old.terminationGroups[0].status, "COMPLETED");
  assert.equal(old.gaps.records.length, 1);
  assert.deepEqual(old.gaps.records[0].tsSeg, [["v", tsAt(2)]]);
  const fresh = model([{ ...rows[0], ts: tsAt(10) }, { ...rows[1], ts: tsAt(11) }, { ...rows[2], ts: tsAt(12) }], parseGaps([gapAt(20)]));
  assert.equal(fresh.terminationGroups[0].status, "UNKNOWN");
  assert.deepEqual(fresh.terminationGroups[0].positions, []);
});

test("a gap record changes no verdict, open item or count", () => {
  fc.assert(
    fc.property(ledgerLines, (lines) => {
      const a = buildModel(lines, null, null);
      const b = buildModel(lines, null, parseGaps([JSON.stringify({ ts: "2099-01-01T00:00:00.000Z", event_name: "e", reason: "r" })]));
      assert.deepEqual(a.cases, b.cases);
      assert.equal(a.summary.n, b.summary.n);
      assert.deepEqual(a.summary.counts, b.summary.counts);
    }),
    { numRuns: 100 },
  );
});

test("buildModel on generated ledgers: broken chain flags match", () => {
  fc.assert(
    fc.property(brokenLedger, ({ lines, brokenPos }) => {
      const m = buildModel(lines, null, null);
      assert.equal(m.intact, false);
      assert.equal(m.firstBrokenSeq, brokenPos);
    }),
    { numRuns: 100 },
  );
});

// ---- 8.2 Property 11 ----
test("Property 11: tree fingerprint is the first snapshot strictly after the claim", () => {
  // **Validates: Requirements 3.5**
  const op = fc.oneof(
    fc.record({ k: fc.constant("claim") }),
    fc.record({ k: fc.constant("snap"), fp: fc.stringMatching(/^[a-f0-9]{1,8}$/) }),
  );
  fc.assert(
    fc.property(fc.array(op, { minLength: 1, maxLength: 25 }), (ops) => {
      const rows = ops.map((o, i) =>
        o.k === "claim" ? claimRow(`c-0-${i + 1}`, String(i + 1)) : { type: "tree_snapshot", payload: { fingerprint: o.fp } },
      );
      const m = buildModel(mk(rows), null, null);
      for (const c of m.cases) {
        const pos = Number(c.taskId);
        const next = ops.findIndex((o, i) => i + 1 > pos && o.k === "snap");
        assert.equal(c.treeFingerprint, next === -1 ? "no snapshot recorded" : ops[next].fp);
      }
    }),
    { numRuns: 200 },
  );
});

// ---- 8.3 Property 12 ----
test("Property 12: Evidence_Trail membership and ordering", () => {
  // **Validates: Requirements 3.10, 5.10, 5.11**
  const op = fc.oneof(
    fc.record({ k: fc.constant("claim") }),
    fc.record({ k: fc.constantFrom("claim_source", "finding", "verdict", "run_not_approved", "run_refused", "noise"), ref: fc.nat(40) }),
    fc.record({ k: fc.constant("snap") }),
    fc.record({ k: fc.constant("hook") }),
  );
  fc.assert(
    fc.property(fc.array(op, { maxLength: 30 }), (ops) => {
      const ids = [];
      const rows = ops.map((o, i) => {
        if (o.k === "claim") {
          const id = `c-0-${i + 1}`;
          ids.push(id);
          return claimRow(id, String(i + 1));
        }
        if (o.k === "snap") return { type: "tree_snapshot", payload: { fingerprint: `fp${i}` } };
        if (o.k === "hook") return { type: "hook_event", payload: { event_name: "Stop" } };
        const id = ids.length ? ids[o.ref % ids.length] : "none";
        if (o.k === "run_not_approved") return { type: o.k, payload: { claimIds: [id], reason: "r" } };
        if (o.k === "noise") return { type: "other", payload: { claimId: "unrelated" } };
        if (o.k === "verdict") return verdictRow(id, "PROVEN");
        return { type: o.k, payload: { claimId: id, source: "s" } };
      });
      const m = buildModel(mk(rows), null, null);
      for (const c of m.cases) {
        const claimPos = Number(c.taskId);
        const expected = new Set([claimPos]);
        rows.forEach((r, i) => {
          const p = r.payload;
          if (r.type === "claim" || r.type === "hook_event" || r.type === "tree_snapshot") return;
          if (p.claimId === c.claimId || (p.claimIds ?? []).includes(c.claimId)) expected.add(i + 1);
        });
        const snap = rows.findIndex((r, i) => i + 1 > claimPos && r.type === "tree_snapshot");
        if (snap !== -1) expected.add(snap + 1);
        const got = c.evidenceTrail.map((t) => t.pos);
        assert.deepEqual(got, [...expected].sort((a, b) => a - b));
        assert.equal(new Set(got).size, got.length);
        for (const t of c.evidenceTrail) assert.equal(t.type, rows[t.pos - 1].type);
      }
    }),
    { numRuns: 200 },
  );
});

// ---- 8.4 Property 15 ----
test("Property 15: testsChanged is one of three shapes and never changes the Verdict", () => {
  // **Validates: Requirements 3.6, 3.7, 22.4, 22.7**
  const field = fc.oneof(
    fc.constant({ absent: true }),
    fc.record({ list: fc.array(fc.record({ status: fc.constantFrom("M", "A", "D", "untracked"), path: fc.string({ minLength: 1, maxLength: 12 }) }), { maxLength: 5 }) }),
    fc.record({ reason: fc.string({ maxLength: 20 }) }),
  );
  const verdicts = fc.constantFrom("PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN");
  fc.assert(
    fc.property(field, verdicts, (fld, verdict) => {
      const build = (withField) => {
        const fin = finding("c-0-1");
        if (withField) {
          if (fld.list) fin.payload.testsChanged = fld.list;
          else if (fld.reason !== undefined) Object.assign(fin.payload, { testsChanged: null, testsChangedReason: fld.reason });
        }
        return model([claimRow("c-0-1"), fin, verdictRow("c-0-1", verdict, ["e-c-0-1-run"])]).cases[0];
      };
      const withF = build(true);
      const without = build(false);
      assert.equal(withF.verdict, verdict);
      assert.equal(withF.verdict, without.verdict);
      assert.equal(withF.reasonCode, without.reasonCode);
      assert.deepEqual(withF.evidenceIds, without.evidenceIds);
      const tc = withF.testsChanged;
      assert.ok(["list", "missing", "null"].includes(tc.kind));
      if (fld.absent) assert.equal(tc.kind, "missing");
      else if (fld.list) {
        assert.equal(tc.kind, "list");
        assert.equal(tc.pathsSegs.length, fld.list.length);
      } else {
        assert.equal(tc.kind, "null");
        assert.deepEqual(tc.reasonSeg, [["v", fld.reason]]);
      }
      assert.equal(without.testsChanged.kind, "missing");
    }),
    { numRuns: 200 },
  );
});

test("buildCase and linkEntriesForClaim are exported and agree with buildModel", () => {
  const lines = buildLines([
    { kind: "claim", specPath: SPECS[0], taskId: "1" },
    { kind: "verdict", ref: 0, choice: 0 },
  ]);
  const p = withPositions(lines);
  const s = summarize(p);
  assert.deepEqual(buildCase(s.items[0], p.entries), buildModel(lines, null, null).cases[0]);
  assert.deepEqual(linkEntriesForClaim(s.items[0].claim.claimId, p.entries).map((e) => e.pos), [1, 2]);
});
