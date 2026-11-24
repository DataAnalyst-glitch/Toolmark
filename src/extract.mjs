// Detect ticks and build Claims (design: Data Models, Event handling). Pure: no file or process access.

/**
 * Tasks unticked in `before` and ticked in `after`, matched by id, once each.
 * Choice: a task id absent from `before` is NOT a tick (no baseline was seen, so
 * "unticked before" is not observed). Duplicate ids in `after` yield one result.
 * @param {{id: string, ticked: boolean}[]} before
 * @param {{id: string, ticked: boolean}[]} after
 * @returns {object[]} tasks from `after`, in `after` order
 */
export function diffTicks(before, after) {
  const was = new Map();
  for (const t of before ?? []) was.set(t.id, t.ticked === true);
  const seen = new Set();
  const out = [];
  for (const t of after ?? []) {
    if (t.ticked !== true || seen.has(t.id)) continue;
    if (was.get(t.id) === false) {
      seen.add(t.id);
      out.push(t);
    }
  }
  return out;
}

// Documented event fields that identify a sub-agent (none seen in probes; normally absent).
const SUB_AGENT_FIELDS = ["sub_agent", "sub_agent_id", "subagent_id"];

/**
 * @param {{event?: object, subAgent?: unknown, envNames?: string[]}} ctx
 * @returns {{surface: "IDE"|"CLI"|"sub-agent"|"unknown", surfaceBasis: "observed"|"inferred"}}
 */
function detectSurface(ctx) {
  const ev = ctx.event;
  if (ctx.subAgent || (ev && typeof ev === "object" && SUB_AGENT_FIELDS.some((f) => ev[f]))) {
    return { surface: "sub-agent", surfaceBasis: "observed" };
  }
  const kiro = new Set((ctx.envNames ?? []).filter((n) => typeof n === "string" && n.startsWith("KIRO_")));
  // Inferred from probe cells: IDE has KIRO_SESSION_ID (few KIRO_*); CLI has many KIRO_* and no KIRO_SESSION_ID.
  if (kiro.has("KIRO_SESSION_ID") && kiro.size <= 3) return { surface: "IDE", surfaceBasis: "inferred" };
  if (!kiro.has("KIRO_SESSION_ID") && kiro.size >= 4) return { surface: "CLI", surfaceBasis: "inferred" };
  // "unknown" is also recorded with basis "inferred" (nothing was observed).
  return { surface: "unknown", surfaceBasis: "inferred" };
}

/**
 * @param {{id: string, text: string}} task
 * @param {{time: string, baselineSha: string|null, seqAtTick: number, specPath: string,
 *          tickSource?: string, sources?: string[], event?: object, subAgent?: unknown, envNames?: string[]}} ctx
 */
export function buildClaim(task, ctx) {
  const sources = [...new Set([...(ctx.sources ?? []), ...(ctx.tickSource ? [ctx.tickSource] : [])])];
  // tickSource is the first source: ctx.sources[0] if given, else ctx.tickSource.
  const tickSource = (ctx.sources && ctx.sources.length > 0 ? ctx.sources[0] : ctx.tickSource) ?? null;
  const { surface, surfaceBasis } = detectSurface(ctx);
  return {
    claimId: `c-${ctx.seqAtTick}-${task.id}`,
    specPath: ctx.specPath,
    taskId: task.id,
    taskText: task.text,
    time: ctx.time,
    baselineSha: ctx.baselineSha ?? null,
    surface,
    surfaceBasis,
    tickSource,
    sources,
    seqAtTick: ctx.seqAtTick,
  };
}
