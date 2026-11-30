// Report_Model builder (design: model.mjs). No I/O. Never imports verdict.mjs: the Verdict,
// reason and evidence ids are copied from `verdict` entries, never recomputed.
// Free-text Ledger values are Seg lists ([["v", value]]); ids, paths and hashes stay plain strings
// (the data shape in the design), and the renderers escape them.
import { withPositions, summarize } from "./summary.mjs";
import { terminationStatus } from "./termination.mjs";
import { buildCoverage, SURFACES } from "./coverage.mjs";
import { layoutBoard } from "./board.mjs";
import { T, f, v } from "./text.mjs";

const EMPTY_COVERAGE = Object.freeze({ version: 1, surfaces: Object.freeze({}) });
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

function claimIdsOf(p) {
  if (!isObj(p)) return [];
  const ids = [];
  if (typeof p.claimId === "string") ids.push(p.claimId);
  if (Array.isArray(p.claimIds)) for (const c of p.claimIds) if (typeof c === "string") ids.push(c);
  return ids;
}

/** First tree_snapshot with a position after pos and a non-empty fingerprint string, or null. */
function snapshotAfter(entries, pos) {
  for (const e of entries) {
    if (e.type !== "tree_snapshot" || e.pos <= pos) continue;
    if (isObj(e.payload) && typeof e.payload.fingerprint === "string" && e.payload.fingerprint !== "") return e;
  }
  return null;
}

/**
 * Entries linked to one claim, ascending position, each once: the claim entry (the tick), the
 * hook_event that carried the tick, every other entry whose payload names the claim (claim_source,
 * finding, verdict, run_not_approved, run_refused and any unknown type), and the first snapshot after.
 */
export function linkEntriesForClaim(claimId, entries) {
  let claimEntry = null;
  for (const e of entries) if (e.type === "claim" && e.payload?.claimId === claimId) claimEntry = e;
  if (claimEntry === null) return [];
  const out = new Map();
  out.set(claimEntry.pos, claimEntry);
  const at = claimEntry.payload.seqAtTick;
  const hook = entries.find((e) => e.pos === at && e.type === "hook_event" && e.pos < claimEntry.pos);
  if (hook) out.set(hook.pos, hook);
  for (const e of entries) {
    if (e.type === "claim" || e.type === "hook_event" || e.type === "tree_snapshot") continue;
    if (claimIdsOf(e.payload).includes(claimId)) out.set(e.pos, e);
  }
  const snap = snapshotAfter(entries, claimEntry.pos);
  if (snap) out.set(snap.pos, snap);
  return [...out.values()].sort((a, b) => a.pos - b.pos);
}

function testsChangedOf(finding) {
  const p = finding.payload;
  if (!Object.hasOwn(p, "testsChanged")) return { kind: "missing" };
  const tc = p.testsChanged;
  if (tc === null) {
    const reason = typeof p.testsChangedReason === "string" ? v(p.testsChangedReason) : f(T.notRecorded);
    return { kind: "null", reasonSeg: [reason] };
  }
  if (Array.isArray(tc)) {
    const pathsSegs = tc.map((item) => {
      if (isObj(item) && typeof item.path === "string") {
        const st = item.status === "D" ? f(T.deletedLabel) : v(item.status ?? "");
        return [v(item.path), f(" ("), st, f(")")];
      }
      return [v(typeof item === "string" ? item : JSON.stringify(item) ?? "")];
    });
    return { kind: "list", pathsSegs };
  }
  return { kind: "missing" };
}

function beforeAfterOf(finding) {
  if (!finding) return { kind: "na" };
  const p = finding.payload;
  if (!Object.hasOwn(p, "beforeAfter")) return { kind: "na" };
  const b = p.beforeAfter;
  if (b === "fail_to_pass" || b === "pass_to_pass") return { kind: b };
  if (b === "not_run") {
    const r = p.beforeAfterReason;
    const known = typeof r === "string" && Object.hasOwn(T.baReasons, r);
    const reasonSeg = known ? [f(T.baReasons[r])] : typeof r === "string" ? [v(r)] : [f(T.notRecorded)];
    return { kind: "not_run", reasonSeg };
  }
  return { kind: "unknown", valueSeg: [v(typeof b === "string" ? b : JSON.stringify(b) ?? "")] };
}

function testHeldOf(finding) {
  if (!finding) return { kind: "na" };
  const p = finding.payload;
  if (!Object.hasOwn(p, "testHeld")) return { kind: "na" };
  const h = p.testHeld;
  if (h === "owner-held" || h === "agent-writable") return { kind: h };
  return { kind: "unknown", valueSeg: [v(typeof h === "string" ? h : JSON.stringify(h) ?? "")] };
}

function runOf(finding) {
  const p = finding.payload;
  const argvSeg = Array.isArray(p.argv) ? [v(p.argv.map(String).join(" "))] : [f(T.notRecorded)];
  const num = (x) => (typeof x === "number" ? x : T.notRecorded);
  return { argvSeg, exitCode: num(p.exitCode), durationMs: num(p.durationMs) };
}

/**
 * item: one summarize() item. entries: positioned entries (withPositions). Returns one Case.
 * run and testsChanged are null when no finding is linked by the verdict's evidence ids.
 */
export function buildCase(item, entries) {
  const claim = item.claim;
  const vp = item.verdict;
  const evidenceIds = vp && Array.isArray(vp.evidence) ? [...vp.evidence] : T.noEvidence;

  let finding = null;
  if (Array.isArray(evidenceIds)) {
    for (const e of entries) {
      if (e.type === "finding" && isObj(e.payload) && evidenceIds.includes(e.payload.evidenceId)) finding = e;
    }
  }

  const snap = snapshotAfter(entries, item.pos);
  const trail = linkEntriesForClaim(claim.claimId, entries).map((e) => ({ pos: e.pos, ts: e.ts, type: e.type }));

  const lastVerdictFor = (id) => {
    let r = null;
    for (const e of entries) if (e.type === "verdict" && e.payload?.claimId === id) r = e;
    return r;
  };
  const claimHistory = item.history.map((h, i) => {
    const ve = lastVerdictFor(h.payload.claimId);
    return { claimId: h.payload.claimId, verdict: ve ? (ve.payload.verdict ?? null) : null, ts: h.ts, ordinal: i + 1 };
  });

  return {
    caseNumber: item.caseNumber,
    claimId: claim.claimId,
    specPath: claim.specPath,
    taskId: claim.taskId,
    taskTextSeg: [v(claim.taskText ?? "")],
    verdict: vp ? (vp.verdict ?? null) : null,
    reasonCode: vp ? (vp.reasonCode ?? null) : null,
    reasonTextSeg: vp ? [v(vp.reasonText ?? "")] : null,
    evidenceIds,
    openAfterBreak: item.openAfterBreak,
    run: finding ? runOf(finding) : null,
    baselineSha: claim.baselineSha ?? null,
    treeFingerprint: snap ? snap.payload.fingerprint : T.noSnapshot,
    surface: claim.surface ?? "unknown",
    surfaceInferred: claim.surfaceBasis === "inferred",
    testsChanged: finding ? testsChangedOf(finding) : null,
    beforeAfter: beforeAfterOf(finding),
    testHeld: testHeldOf(finding),
    evidenceTrail: trail,
    claimHistory,
  };
}

function groupBySurface(items) {
  const bySurface = new Map();
  for (const it of items) {
    const s = it.claim.surface ?? "unknown";
    if (!bySurface.has(s)) bySurface.set(s, []);
    bySurface.get(s).push(it);
  }
  const rank = (s) => (SURFACES.includes(s) ? SURFACES.indexOf(s) : SURFACES.length);
  return [...bySurface.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([surface, group]) => ({ surface, group }));
}

/** lines: Ledger lines already read. coverageData: validated data or null. gaps: parseGaps result or null. */
export function buildModel(lines, coverageData, gaps) {
  const positioned = withPositions(lines);
  const { entries } = positioned;
  const summary = summarize(positioned);
  const g = gaps ?? { present: false, records: [], unreadable: 0 };
  const cases = summary.items.map((it) => buildCase(it, entries));
  const coverage = buildCoverage(coverageData ?? EMPTY_COVERAGE, summary);
  const terminationGroups = groupBySurface(summary.items).map(({ surface, group }) => ({
    surface,
    ...terminationStatus(group, entries, g),
  }));
  return {
    generatedAtTs: entries.length > 0 ? entries[entries.length - 1].ts : null,
    intact: positioned.intact,
    firstBrokenSeq: positioned.firstBrokenSeq,
    headHash: positioned.headHash,
    entryCount: entries.length,
    cases,
    summary,
    coverage,
    terminationGroups,
    gaps: {
      present: g.present === true,
      unreadableFile: g.unreadableFile === true,
      unreadable: g.unreadable ?? 0,
      records: (g.records ?? []).map((r) => ({
        index: r.index,
        tsSeg: [r.ts],
        eventNameSeg: [r.event_name],
        reasonSeg: [r.reason],
      })),
    },
    board: cases.length > 0 ? layoutBoard(cases, entries) : null,
  };
}
