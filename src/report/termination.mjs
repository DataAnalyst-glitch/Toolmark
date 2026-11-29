// Termination_Status (design: termination.mjs). Pure. Never guesses; never reads task_success.

// Ledger entry types that state a run ended. toolmark-core writes none, so both lists are empty.
export const TERMINATION_MARKERS = { TERMINATED: [], FAILED: [] };

/**
 * group: Current_Claim items sharing a Surface (summarize items: pos, claim, verdictPos,
 *   openAfterBreak; optional ts of the claim entry).
 * entries: positioned entries from withPositions ({ pos, type, payload, ts? }).
 * gaps: parseGaps result.
 * Returns { status, positions, blockedBy }.
 */
export function terminationStatus(group, entries, gaps) {
  const claims = Array.isArray(group) ? group : [];
  const all = Array.isArray(entries) ? entries : [];
  const unknown = { status: "UNKNOWN", positions: [], blockedBy: [] };
  if (claims.length === 0) return unknown;

  const earliest = claims.reduce((a, b) => (b.pos < a.pos ? b : a));
  const startPos = earliest.pos;
  const lastClaimPos = claims.reduce((m, c) => Math.max(m, c.pos), 0);
  const startEntry = all.find((e) => e.pos === startPos);
  const startTs = typeof earliest.ts === "string" ? earliest.ts : typeof startEntry?.ts === "string" ? startEntry.ts : null;

  const inWindow = all.filter((e) => e.pos >= startPos);
  const claimIds = new Set(claims.map((c) => c.claim?.claimId).filter((x) => x !== undefined));

  for (const status of ["TERMINATED", "FAILED"]) {
    const types = TERMINATION_MARKERS[status];
    const hit = inWindow.find((e) => types.includes(e.type) && claimIds.has(e.payload?.claimId));
    if (hit) return { status, positions: [hit.pos], blockedBy: [] };
  }

  const blockedBy = inWindow.filter((e) => e.type === "capture_error").map((e) => e.pos);
  const records = gaps && Array.isArray(gaps.records) ? gaps.records : [];
  for (const g of records) {
    // Without a claim timestamp the window start is unknown: count the record (extra doubt only).
    if (startTs === null || (typeof g.rawTs === "string" && g.rawTs >= startTs)) blockedBy.push(g.index);
  }
  if (blockedBy.length > 0) return { status: "UNKNOWN", positions: [], blockedBy };

  const hasVerdict = (c) => c.verdictPos !== null && c.verdictPos !== undefined;
  const withVerdict = claims.filter(hasVerdict);
  const noBreak = claims.every((c) => !c.openAfterBreak);
  if (withVerdict.length === claims.length && noBreak) {
    const snap = inWindow.find((e) => e.type === "tree_snapshot" && e.pos > lastClaimPos);
    if (snap) return { status: "COMPLETED", positions: [lastClaimPos, snap.pos], blockedBy: [] };
  }

  if (withVerdict.length > 0 && withVerdict.length < claims.length) {
    return { status: "PARTIAL", positions: withVerdict.map((c) => c.pos).sort((a, b) => a - b), blockedBy: [] };
  }
  return unknown;
}
