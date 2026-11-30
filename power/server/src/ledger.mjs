import { canonicalize, sha256Hex } from "./canon.mjs";

/** prev of entry 1: 64 zeros. */
export const GENESIS = "0".repeat(64);

const HEX64 = /^[0-9a-f]{64}$/;

function hashOf(seq, ts, type, payload, prev) {
  return sha256Hex(canonicalize({ seq, ts, type, payload, prev }));
}

/** Build a ledger entry. The hash covers {seq, ts, type, payload, prev}, not itself. */
export function buildEntry(seq, ts, type, payload, prev) {
  // Store the canonical form so hashed, stored and in-memory payloads are identical (e.g. -0 becomes 0).
  const canonicalPayload = JSON.parse(canonicalize(payload));
  return {
    hash: hashOf(seq, ts, type, canonicalPayload, prev),
    payload: canonicalPayload,
    prev,
    seq,
    ts,
    type,
  };
}

/** One canonical JSON line (no trailing newline), hash included. */
export function serializeEntry(entry) {
  return canonicalize(entry);
}

/** JSON.parse plus shape check. Throws TypeError on a bad shape. */
export function parseEntry(line) {
  const e = JSON.parse(line);
  if (e === null || typeof e !== "object" || Array.isArray(e)) {
    throw new TypeError("ledger entry must be an object");
  }
  const keys = Object.keys(e).sort().join(",");
  if (keys !== "hash,payload,prev,seq,ts,type") {
    throw new TypeError("ledger entry has wrong fields");
  }
  if (!Number.isInteger(e.seq) || e.seq < 1) throw new TypeError("bad seq");
  if (typeof e.ts !== "string") throw new TypeError("bad ts");
  if (typeof e.type !== "string") throw new TypeError("bad type");
  if (e.payload === null || typeof e.payload !== "object" || Array.isArray(e.payload)) {
    throw new TypeError("bad payload");
  }
  if (typeof e.prev !== "string" || !HEX64.test(e.prev)) throw new TypeError("bad prev");
  if (typeof e.hash !== "string" || !HEX64.test(e.hash)) throw new TypeError("bad hash");
  return e;
}

/**
 * Check a ledger line by line.
 * Returns {intact, count, firstBrokenSeq, headHash}.
 * firstBrokenSeq is the expected seq (index + 1) of the first failing line, or null.
 * headHash is the hash of the last verified line (genesis when none).
 * Limit: dropping trailing entries is not detectable from the file alone;
 * compare headHash with an anchor stored outside the workspace.
 */
export function verifyChain(lines) {
  let prev = GENESIS;
  for (let i = 0; i < lines.length; i++) {
    const expectedSeq = i + 1;
    let e;
    try {
      e = parseEntry(lines[i]);
    } catch {
      return { intact: false, count: i, firstBrokenSeq: expectedSeq, headHash: prev };
    }
    if (
      e.seq !== expectedSeq ||
      e.prev !== prev ||
      safeHash(e) !== e.hash
    ) {
      return { intact: false, count: i, firstBrokenSeq: expectedSeq, headHash: prev };
    }
    prev = e.hash;
  }
  return { intact: true, count: lines.length, firstBrokenSeq: null, headHash: prev };
}

function safeHash(e) {
  try {
    return hashOf(e.seq, e.ts, e.type, e.payload, e.prev);
  } catch {
    return null;
  }
}
