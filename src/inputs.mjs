// Builds the Verdict_Input from already-read data. Pure: no git, no file access.
// The caller (cli verify) does the reads and passes them in.

const HOOK_SOURCES = ["task_update_hook", "post_task_exec_hook"];
const SUPPORTED_SURFACES = ["IDE", "CLI", "sub-agent"];

export function captureComplete(claim, entries, gaps) {
  const list = Array.isArray(entries) ? entries : [];
  const gapList = Array.isArray(gaps) ? gaps : [];
  const sources = [...(Array.isArray(claim.sources) ? claim.sources : [])];
  for (const e of list) {
    if (e && e.type === "claim_source" && e.payload && e.payload.claimId === claim.claimId) {
      sources.push(e.payload.source);
    }
  }
  if (!sources.some((s) => HOOK_SOURCES.includes(s))) return false;
  if (!list.some((e) => e && e.type === "tree_snapshot" && e.seq > claim.seqAtTick)) return false;
  if (list.some((e) => e && e.type === "capture_error" && e.seq >= claim.seqAtTick)) return false;
  if (gapList.some((g) => g && typeof g.ts === "string" && g.ts >= claim.time)) return false;
  return true;
}

export function treeMatch(claim, entries, currentFp) {
  if (typeof currentFp !== "string" || currentFp === "") return false;
  let latest = null;
  for (const e of Array.isArray(entries) ? entries : []) {
    if (e && e.type === "tree_snapshot" && e.seq > claim.seqAtTick) {
      if (latest === null || e.seq > latest.seq) latest = e;
    }
  }
  if (latest === null) return false;
  const fp = latest.payload && latest.payload.fingerprint;
  return typeof fp === "string" && fp !== "" && fp === currentFp;
}

function promptMatched(claim, entries, promptMatch) {
  if (typeof promptMatch !== "string" || promptMatch === "") return false;
  const needle = promptMatch.toLowerCase();
  return (Array.isArray(entries) ? entries : []).some((e) => {
    if (!e || e.type !== "hook_event" || !(e.seq < claim.seqAtTick)) return false;
    const p = e.payload || {};
    const name = p.hook_event_name ?? p.event_name;
    if (name !== "UserPromptSubmit") return false;
    return typeof p.prompt === "string" && p.prompt.toLowerCase().includes(needle);
  });
}

// ctx shape:
//   verifier:      object | null   resolved verifier (config.resolveVerifier); null = none
//   result:        "passed"|"failed"|"absent"|"could_not_run"|null
//                  (a RunResult object with a .result field is also accepted)
//   entries:       parsed ledger entries
//   gaps:          parsed gaps.jsonl records
//   currentFp:     string|null   fingerprint computed by the caller just before the run
//   ownerDecision: null | { promptMatch: string }   from the task's config entry
//   evidenceIds:   string[]
export function buildInput(claim, ctx) {
  const entries = ctx.entries || [];
  const gaps = ctx.gaps || [];
  const od = ctx.ownerDecision || null;
  const result =
    ctx.result && typeof ctx.result === "object" ? ctx.result.result ?? null : ctx.result ?? null;
  return {
    hasVerifier: ctx.verifier != null,
    result,
    captureComplete: captureComplete(claim, entries, gaps),
    surfaceSupported: SUPPORTED_SURFACES.includes(claim.surface),
    treeMatch: treeMatch(claim, entries, ctx.currentFp ?? null),
    ownerDecision: od !== null,
    promptMatched: od !== null ? promptMatched(claim, entries, od.promptMatch) : false,
    evidenceIds: Array.isArray(ctx.evidenceIds) ? [...ctx.evidenceIds] : [],
  };
}
