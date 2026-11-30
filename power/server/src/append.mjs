import { appendFileSync, closeSync, fsyncSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { redact } from "./redact.mjs";
import { withLock } from "./lock.mjs";
import { GENESIS, buildEntry, parseEntry, serializeEntry } from "./ledger.mjs";

function paths(dir) {
  const base = join(dir, ".toolmark");
  return { base, ledger: join(base, "ledger.jsonl"), lock: join(base, "ledger.lock") };
}

/** All non-empty ledger lines in file order. Missing file gives []. */
export function readLines(dir) {
  let text;
  try {
    text = readFileSync(paths(dir).ledger, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
  return text.split("\n").filter((l) => l.length > 0);
}

/**
 * Redact the payload, then under the ledger lock append one entry with seq+1 and
 * prev = last hash (genesis when empty). Append only, then fsync.
 * Throws on any failure (LockError on lock timeout); the caller exits non-zero.
 * lockOpts is passed to withLock (tests use a short timeout).
 */
export function appendEntry(dir, type, payload, lockOpts = {}) {
  const p = paths(dir);
  mkdirSync(p.base, { recursive: true });
  const safe = redact(payload);
  return withLock(
    p.lock,
    () => {
      const lines = readLines(dir);
      let seq = 1;
      let prev = GENESIS;
      if (lines.length > 0) {
        const last = parseEntry(lines[lines.length - 1]);
        seq = last.seq + 1;
        prev = last.hash;
      }
      const entry = buildEntry(seq, new Date().toISOString(), type, safe, prev);
      appendFileSync(p.ledger, serializeEntry(entry) + "\n");
      const fd = openSync(p.ledger, "r+");
      try {
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      return entry;
    },
    lockOpts,
  );
}
