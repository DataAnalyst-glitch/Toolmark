import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  GENESIS,
  buildEntry,
  serializeEntry,
  parseEntry,
  verifyChain,
} from "../src/ledger.mjs";

const TS = "2026-11-24T10:00:00.000Z";

function makeChain(payloads) {
  const lines = [];
  let prev = GENESIS;
  payloads.forEach((p, i) => {
    const e = buildEntry(i + 1, TS, "hook_event", p, prev);
    lines.push(serializeEntry(e));
    prev = e.hash;
  });
  return lines;
}

test("genesis prev is 64 zeros and entry 1 verifies", () => {
  const e = buildEntry(1, TS, "hook_event", { a: 1 }, GENESIS);
  assert.equal(GENESIS, "0".repeat(64));
  assert.equal(e.prev, GENESIS);
  assert.match(e.hash, /^[0-9a-f]{64}$/);
  const r = verifyChain([serializeEntry(e)]);
  assert.deepEqual(r, { intact: true, count: 1, firstBrokenSeq: null, headHash: e.hash });
});

test("empty ledger is intact with count 0", () => {
  const r = verifyChain([]);
  assert.equal(r.intact, true);
  assert.equal(r.count, 0);
  assert.equal(r.headHash, GENESIS);
});

test("serialize is canonical and round trips", () => {
  const e = buildEntry(1, TS, "finding", { z: 1, a: { y: 2, b: 3 } }, GENESIS);
  const line = serializeEntry(e);
  assert.ok(line.startsWith('{"hash":"'));
  assert.equal(serializeEntry(parseEntry(line)), line);
});

test("parseEntry rejects bad shapes", () => {
  assert.throws(() => parseEntry("[]"));
  assert.throws(() => parseEntry('{"seq":1}'));
  assert.throws(() => parseEntry("not json"));
});

test("tamper: modified field", () => {
  const lines = makeChain([{ n: 1 }, { n: 2 }, { n: 3 }]);
  const e = parseEntry(lines[1]);
  e.payload = { n: 99 };
  lines[1] = serializeEntry(e);
  const r = verifyChain(lines);
  assert.equal(r.intact, false);
  assert.equal(r.firstBrokenSeq, 2);
});

test("tamper: deleted entry", () => {
  const lines = makeChain([{ n: 1 }, { n: 2 }, { n: 3 }]);
  lines.splice(1, 1);
  const r = verifyChain(lines);
  assert.equal(r.intact, false);
  assert.equal(r.firstBrokenSeq, 2);
});

test("tamper: inserted entry", () => {
  const lines = makeChain([{ n: 1 }, { n: 2 }]);
  const forged = { ...parseEntry(lines[0]), payload: { forged: true } };
  lines.splice(1, 0, serializeEntry(forged));
  const r = verifyChain(lines);
  assert.equal(r.intact, false);
  assert.equal(r.firstBrokenSeq, 2);
});

test("tamper: reordered entries", () => {
  const lines = makeChain([{ n: 1 }, { n: 2 }, { n: 3 }]);
  [lines[1], lines[2]] = [lines[2], lines[1]];
  const r = verifyChain(lines);
  assert.equal(r.intact, false);
  assert.equal(r.firstBrokenSeq, 2);
});

test("unparseable line breaks the chain at its seq", () => {
  const lines = makeChain([{ n: 1 }, { n: 2 }]);
  lines[1] = "garbage";
  assert.equal(verifyChain(lines).firstBrokenSeq, 2);
});

test("negative zero in payload is stored canonically and round trips", () => {
  const e = buildEntry(1, TS, "hook_event", { x: -0 }, GENESIS);
  assert.ok(Object.is(e.payload.x, 0));
  const line = serializeEntry(e);
  assert.deepEqual(parseEntry(line), e);
  assert.equal(verifyChain([line]).intact, true);
});
// Feature: toolmark-core, Property 3: Ledger entry serialization round trip
// **Validates: Requirements 10.8, 2.2**
test("Property 3: ledger entry serialization round trip", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 1_000_000 }),
      fc.string(),
      fc.string(),
      fc.jsonValue(),
      fc.stringMatching(/^[0-9a-f]{64}$/),
      (seq, ts, type, v, prev) => {
        const e = buildEntry(seq, ts, type, { v }, prev);
        const line = serializeEntry(e);
        assert.equal(serializeEntry(parseEntry(line)), line);
        assert.deepEqual(parseEntry(line), e);
      },
    ),
    { numRuns: 200 },
  );
});

// Feature: toolmark-core, Property 5: Tampering breaks the chain
// **Validates: Requirements 10.6, 10.7**
// Limit: removing trailing entries leaves a valid shorter chain; that is
// caught only by comparing headHash with an external anchor.
test("Property 5: tampering breaks the chain", () => {
  const chainArb = fc
    .array(fc.jsonValue(), { minLength: 2, maxLength: 8 })
    .map((vs) => makeChain(vs.map((v) => ({ v }))));
  fc.assert(
    fc.property(
      chainArb,
      fc.nat(),
      fc.nat(),
      fc.constantFrom("modify", "delete", "insert", "swap"),
      (lines, a, b, kind) => {
        assert.equal(verifyChain(lines).intact, true);
        const n = lines.length;
        const out = [...lines];
        let expected;
        if (kind === "modify") {
          const i = a % n;
          const e = parseEntry(out[i]);
          e.payload = { ...e.payload, tampered: true };
          out[i] = serializeEntry(e);
          expected = i + 1;
        } else if (kind === "delete") {
          const i = a % (n - 1); // not the last entry
          out.splice(i, 1);
          expected = i + 1;
        } else if (kind === "insert") {
          const i = a % (n + 1);
          const forged = {
            hash: "f".repeat(64),
            payload: { forged: true },
            prev: GENESIS,
            seq: i + 1,
            ts: TS,
            type: "hook_event",
          };
          out.splice(i, 0, serializeEntry(forged));
          expected = i + 1;
        } else {
          const i = a % n;
          let j = b % n;
          if (j === i) j = (i + 1) % n;
          [out[i], out[j]] = [out[j], out[i]];
          expected = Math.min(i, j) + 1;
        }
        const r = verifyChain(out);
        assert.equal(r.intact, false);
        assert.equal(r.firstBrokenSeq, expected);
      },
    ),
    { numRuns: 200 },
  );
});
