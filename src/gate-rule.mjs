// Pure blocking rule for the evidence gate (design: Gate). No file, no process.

/** Leading task id of a task name ("1.2 text" or "1.2. text"), else null. */
export function taskIdOf(taskName) {
  if (typeof taskName !== "string") return null;
  const m = /^(\d+(?:\.\d+)*)(?:\.|\s|$)/.exec(taskName);
  return m ? m[1] : null;
}

/**
 * entries: parsed Ledger entries ({seq, type, payload}).
 * specPath: only claims of this spec count; null means every spec.
 * startingTaskId: claims of this task id never block; null exempts nothing.
 * Returns the blocking claim entries sorted by seq.
 */
export function blockingClaims(entries, specPath, startingTaskId) {
  const claims = entries.filter((e) => e.type === "claim" && (specPath === null || e.payload.specPath === specPath));
  const latest = new Map();
  const allowed = new Set();
  for (const e of entries) {
    if (e.type === "verdict") {
      const cur = latest.get(e.payload.claimId);
      if (!cur || e.seq > cur.seq) latest.set(e.payload.claimId, e);
    } else if (e.type === "owner_allow") {
      allowed.add(e.payload.claimId);
    }
  }
  const out = claims.filter((c) => {
    const v = latest.get(c.payload.claimId);
    if (!v || v.payload.verdict !== "CONTRADICTED") return false;
    if (allowed.has(c.payload.claimId)) return false;
    if (startingTaskId !== null && c.payload.taskId === startingTaskId) return false;
    const superseded = claims.some((d) => {
      if (d.seq <= c.seq) return false;
      if (d.payload.specPath !== c.payload.specPath || d.payload.taskId !== c.payload.taskId) return false;
      const dv = latest.get(d.payload.claimId);
      return Boolean(dv) && dv.payload.verdict !== "CONTRADICTED";
    });
    return !superseded;
  });
  return out.sort((a, b) => a.seq - b.seq);
}

/** The Requirement 6 criterion 3 line for the first blocking claim; verdictOf gives its latest verdict entry. */
export function gateMessage(blocking, verdictOf) {
  const first = blocking[0];
  const v = verdictOf(first.payload.claimId);
  const ev = v && Array.isArray(v.payload.evidence) && v.payload.evidence.length > 0 ? String(v.payload.evidence[0]) : "none";
  const more = blocking.length > 1 ? ` (${blocking.length - 1} more)` : "";
  return `Toolmark: task ${first.payload.taskId} claim ${first.payload.claimId} is CONTRADICTED (evidence ${ev}). Owner: fix it and run verify, or run allow. The blocked task stays [~] (in progress).${more}`;
}
