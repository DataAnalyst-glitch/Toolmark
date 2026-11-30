// Positions, Current_Claims, Open_Items and the two summary lines (design: summary.mjs).
// Trust is by 1-based line position, never by the stored seq field. No prose here: text comes from T.
import { parseEntry, verifyChain } from "../ledger.mjs";
import { T } from "./text.mjs";

export const VERDICTS = Object.freeze(["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"]);
export const REASON_CODES = Object.freeze(["NO_VERIFIER", "CAPTURE_INCOMPLETE", "SURFACE_UNSUPPORTED"]);

const REPORT_CMD = "node src/cli.mjs report";

/** Parse each line; pos is the 1-based line position. A line that does not parse is left out. */
export function withPositions(lines) {
  const chain = verifyChain(lines);
  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const pos = i + 1;
    let e;
    try {
      e = parseEntry(lines[i]);
    } catch {
      continue;
    }
    entries.push({
      pos,
      trusted: chain.intact || pos < chain.firstBrokenSeq,
      ts: e.ts,
      type: e.type,
      payload: e.payload,
    });
  }
  return {
    entries,
    intact: chain.intact,
    firstBrokenSeq: chain.firstBrokenSeq,
    headHash: chain.headHash,
  };
}

const keyOf = (p) => `${p.specPath}\u0000${p.taskId}`;

/** Map of Task_Key -> { claim, history } where claim has the highest pos. */
export function currentClaims(entries) {
  const groups = new Map();
  for (const e of entries) {
    if (e.type !== "claim") continue;
    const k = keyOf(e.payload);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  const out = new Map();
  for (const [k, list] of groups) {
    const sorted = [...list].sort((a, b) => a.pos - b.pos);
    out.set(k, { claim: sorted[sorted.length - 1], history: sorted.slice(0, -1) });
  }
  return out;
}

/**
 * input: the result of withPositions (entries, intact, firstBrokenSeq, headHash).
 * Returns { items, open, counts, n, m, intact, firstBrokenSeq, headHash }.
 * items: every Current_Claim in ascending position order, caseNumber = rank from 1.
 */
export function summarize(input) {
  const { entries, intact = true, firstBrokenSeq = null, headHash = null } = input;
  const lastVerdict = new Map();
  const allowedIds = new Set();
  for (const e of entries) {
    if (e.type === "verdict") lastVerdict.set(e.payload.claimId, e);
    else if (e.type === "owner_allow" && e.trusted !== false) allowedIds.add(e.payload.claimId);
  }
  const groups = [...currentClaims(entries).entries()].sort((a, b) => a[1].claim.pos - b[1].claim.pos);
  const counts = { PROVEN: 0, NOT_PROVEN: 0, CONTRADICTED: 0, UNKNOWN: 0 };
  const items = groups.map(([taskKey, g], i) => {
    const vEntry = lastVerdict.get(g.claim.payload.claimId) ?? null;
    const verdict = vEntry ? vEntry.payload : null;
    const verdictWord = verdict && VERDICTS.includes(verdict.verdict) ? verdict.verdict : "UNKNOWN";
    const afterBreak = (p) => !intact && p >= firstBrokenSeq;
    const openAfterBreak = afterBreak(g.claim.pos) || (vEntry !== null && afterBreak(vEntry.pos));
    const isOpen = verdict === null || verdict.verdict !== "PROVEN" || (!intact && openAfterBreak);
    counts[verdictWord]++;
    return {
      taskKey,
      caseNumber: i + 1,
      pos: g.claim.pos,
      claim: g.claim.payload,
      history: g.history,
      verdict,
      verdictPos: vEntry ? vEntry.pos : null,
      verdictWord,
      reasonCode: verdict?.reasonCode ?? null,
      openAfterBreak,
      isOpen,
      allowed: allowedIds.has(g.claim.payload.claimId),
    };
  });
  const open = items.filter((it) => it.isOpen);
  return { items, open, counts, n: open.length, m: items.length, intact, firstBrokenSeq, headHash };
}

/** Fixed next-step text for one Open_Item (null for an item that is not open). */
export function nextStep(item) {
  if (!item.isOpen) return null;
  const s = T.nextSteps;
  if (item.verdict === null) return s.noVerdict;
  switch (item.verdict.verdict) {
    case "CONTRADICTED":
      return s.contradicted;
    case "UNKNOWN":
      if (item.reasonCode === "NO_VERIFIER") return s.noVerifier;
      if (item.reasonCode === "SURFACE_UNSUPPORTED") return s.surfaceUnsupported;
      if (item.reasonCode === "CAPTURE_INCOMPLETE") return s.captureIncomplete;
      return s.notProven;
    case "PROVEN":
      return s.afterBreak;
    default:
      return s.notProven;
  }
}

export function openItemsLine(summary, headHash = summary.headHash) {
  return T.openItemsLine(summary.n, summary.counts, headHash);
}

/** { line, hint }: the verify summary line and one next-step hint. */
export function verifySummaryLine(summary) {
  const line = openItemsLine(summary);
  const first = summary.open[0];
  const hint = first ? T.verifyHint(nextStep(first), REPORT_CMD) : T.verifyHintNone(REPORT_CMD);
  return { line, hint };
}
