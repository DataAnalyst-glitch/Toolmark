// PreTaskExec hook entry: blocks the next task while a claim is CONTRADICTED (design: Gate).
// Reads the Ledger only. Writes nothing, runs nothing, prints nothing on stdout.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { finish, readPayload } from "./hookio.mjs";
import { readLedgerLines } from "./ledger-read.mjs";
import { parseEntry, verifyChain } from "./ledger.mjs";
import { blockingClaims, gateMessage, taskIdOf } from "./gate-rule.mjs";

const notBlocking = (cause) => ({ code: 0, line: `Toolmark gate: ${cause}; not blocking.` });

/** Returns {code, line?}. Pure over the payload and the Ledger file; never throws for bad input. */
export function evaluate(payload, root) {
  if (typeof payload.spec_name !== "string" || payload.spec_name === "") {
    return notBlocking("payload not usable (spec_name missing)");
  }
  const specPath = path.relative(root, path.resolve(payload.spec_name)).split(path.sep).join("/");
  const lines = readLedgerLines(root);
  if (lines.length === 0) return notBlocking("ledger not found");
  const entries = [];
  for (const l of lines) {
    try {
      entries.push(parseEntry(l));
    } catch {
      return notBlocking("unparseable ledger line");
    }
  }
  const chain = verifyChain(lines);
  if (!chain.intact) return notBlocking(`chain broken at seq ${chain.firstBrokenSeq}`);
  const blocking = blockingClaims(entries, specPath, taskIdOf(payload.task_name));
  if (blocking.length === 0) return { code: 0 };
  const verdictOf = (claimId) =>
    entries.filter((e) => e.type === "verdict" && e.payload.claimId === claimId).sort((a, b) => b.seq - a.seq)[0] ?? null;
  return { code: 2, line: gateMessage(blocking, verdictOf) };
}

function run() {
  try {
    const r = readPayload(0);
    if (!r.ok) return finish(0, `Toolmark gate: payload not usable (${r.cause}); not blocking.`);
    const res = evaluate(r.payload, process.cwd());
    return finish(res.code, res.line);
  } catch (e) {
    return finish(0, `Toolmark gate: payload not usable (${e?.message ?? "error"}); not blocking.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) run();
