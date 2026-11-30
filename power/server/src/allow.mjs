// Owner command: allow <claim id>. Releases one blocked claim for the gate; no verdict changes.
import { appendEntry, readLines } from "./append.mjs";
import { askApproval } from "./approval.mjs";
import { blockingClaims } from "./gate-rule.mjs";
import { parseEntry, verifyChain } from "./ledger.mjs";

const PROMPT = "Type YES (capital letters) to release this claim for the gate: ";

/**
 * opts: { root, claimId, stdin, isTTY, write }. Returns the exit code.
 * Any refusal appends nothing and returns 1.
 */
export async function runAllow({ root, claimId, stdin, isTTY, write, promptWrite }) {
  if (typeof claimId !== "string" || claimId === "") {
    write("allow needs a claim id: node src/cli.mjs allow <claim id>");
    return 1;
  }
  const lines = readLines(root);
  const chain = verifyChain(lines);
  if (!chain.intact) {
    write(`Ledger chain broken at seq ${chain.firstBrokenSeq}. Nothing was recorded.`);
    return 1;
  }
  const entries = lines.map((l) => parseEntry(l));
  const target = blockingClaims(entries, null, null).find((c) => c.payload.claimId === claimId);
  if (!target) {
    write(`Claim ${claimId} is not a claim whose latest verdict is CONTRADICTED and still blocks. Nothing was recorded.`);
    return 1;
  }
  const v = entries
    .filter((e) => e.type === "verdict" && e.payload.claimId === claimId)
    .sort((a, b) => b.seq - a.seq)[0];
  const evidence = Array.isArray(v?.payload.evidence) && v.payload.evidence.length > 0 ? String(v.payload.evidence[0]) : "none";
  const { taskId, specPath } = target.payload;
  write(`Claim: ${claimId} (task ${taskId}, ${specPath})`);
  write(`Verdict: CONTRADICTED. Reason: ${v?.payload.reasonText ?? "not recorded"}`);
  write(`Evidence id: ${evidence}`);
  write("This releases the gate for this claim only. The verdict stays CONTRADICTED in the report.");
  const approved = await askApproval({ stdin, isTTY, write: promptWrite ?? ((s) => process.stdout.write(s)), prompt: PROMPT });
  if (!approved) {
    write("\nNot approved. Nothing was recorded.");
    return 1;
  }
  const entry = appendEntry(root, "owner_allow", { claimId, taskId, specPath, evidenceId: evidence });
  write(`Recorded owner_allow at seq ${entry.seq}.`);
  return 0;
}
