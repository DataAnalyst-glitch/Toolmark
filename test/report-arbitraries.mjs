// Shared generators for report tests. No top-level side effects.
import fc from "fast-check";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";

export const SPECS = [".kiro/specs/a/tasks.md", ".kiro/specs/b/tasks.md", ".kiro/specs/c/tasks.md"];
export const TASK_IDS = ["1", "1.1", "2", "3.2"];
const VERDICT_CHOICES = [
  ["PROVEN", null],
  ["NOT_PROVEN", null],
  ["CONTRADICTED", null],
  ["UNKNOWN", "NO_VERIFIER"],
  ["UNKNOWN", "CAPTURE_INCOMPLETE"],
  ["UNKNOWN", "SURFACE_UNSUPPORTED"],
];

/** Build ledger lines from plain ops using the real buildEntry and serializeEntry. */
export function buildLines(ops) {
  const lines = [];
  const claimIds = [];
  let prev = GENESIS;
  const base = Date.UTC(2026, 10, 30, 0, 0, 0);
  ops.forEach((op, i) => {
    const seq = i + 1;
    const ts = new Date(base + seq * 1000).toISOString();
    let type = "hook_event";
    let payload = { name: "x" };
    if (op.kind === "claim") {
      type = "claim";
      const claimId = `c-${seq}-${op.taskId}`;
      claimIds.push(claimId);
      payload = { claimId, specPath: op.specPath, taskId: op.taskId, surface: "ide" };
    } else if (op.kind === "verdict" && claimIds.length > 0) {
      type = "verdict";
      const claimId = claimIds[op.ref % claimIds.length];
      const [verdict, reasonCode] = VERDICT_CHOICES[op.choice % VERDICT_CHOICES.length];
      payload = { claimId, taskId: "x", verdict, reasonCode, reasonText: "r", evidence: "no evidence exists" };
    }
    const e = buildEntry(seq, ts, type, payload, prev);
    prev = e.hash;
    lines.push(serializeEntry(e));
  });
  return lines;
}

export const opArb = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("claim"), specPath: fc.constantFrom(...SPECS), taskId: fc.constantFrom(...TASK_IDS) }) },
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("verdict"), ref: fc.nat(50), choice: fc.nat(50) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("other") }) },
);

/** Valid Ledger: array of serialized lines (intact chain). */
export const ledgerLines = fc.array(opArb, { maxLength: 30 }).map(buildLines);

/** Ledger lines plus an index at which one line's stored hash is changed (breaks the chain there). */
export const brokenLedger = fc
  .tuple(fc.array(opArb, { minLength: 1, maxLength: 30 }).map(buildLines), fc.nat(1000))
  .map(([lines, k]) => {
    const idx = k % lines.length;
    const copy = [...lines];
    const e = JSON.parse(copy[idx]);
    e.hash = e.hash[0] === "a" ? "b" + e.hash.slice(1) : "a" + e.hash.slice(1);
    copy[idx] = JSON.stringify(e);
    return { lines: copy, brokenPos: idx + 1 };
  });

/** Gap lines: valid records, junk, empty lines. */
export const gapLines = fc.array(
  fc.oneof(
    fc.record({ ts: fc.constant("2026-11-30T00:00:00.000Z"), event_name: fc.string({ maxLength: 10 }), reason: fc.string({ maxLength: 10 }) }).map((r) => JSON.stringify(r)),
    fc.string({ maxLength: 20 }),
    fc.constant(""),
    fc.constant("{not json"),
    fc.constant("[1,2]"),
  ),
  { maxLength: 15 },
);

/** Strings built to break Markdown and HTML. */
export const awfulString = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc
    .array(
      fc.constantFrom("<script>", "</", "`", "``", "|", "\\", "*", "_", "[", "](", "&lt;", "&", "\n", "\r\n", " ", "- ", "1. ", "http://x.y", "@", "\u0000", "\u200b", "\"", "'"),
      { maxLength: 12 },
    )
    .map((a) => a.join("")),
);
