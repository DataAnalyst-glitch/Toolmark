// Read-only reader for the Ledger and gaps.jsonl. Used by hooks and the server, so they never import append.mjs.
import { readFileSync } from "node:fs";
import { join } from "node:path";

function readText(file) {
  try {
    return readFileSync(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

/** Non-empty ledger lines in file order. A missing file gives []. */
export function readLedgerLines(root) {
  const text = readText(join(root, ".toolmark", "ledger.jsonl"));
  return text === null ? [] : text.split("\n").filter((l) => l.length > 0);
}

/** Raw text of gaps.jsonl, or null when the file is missing. */
export function readGapsText(root) {
  return readText(join(root, ".toolmark", "gaps.jsonl"));
}
