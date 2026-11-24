import { test } from "node:test";
import fc from "fast-check";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendEntry, readLines } from "../src/append.mjs";
import { LockError } from "../src/lock.mjs";
import { GENESIS, verifyChain } from "../src/ledger.mjs";

function tmp() {
  return mkdtempSync(join(tmpdir(), "toolmark-append-"));
}

test("first entry has genesis prev and seq 1; second chains to it", () => {
  const dir = tmp();
  try {
    const a = appendEntry(dir, "hook_event", { n: 1 });
    const b = appendEntry(dir, "hook_event", { n: 2 });
    assert.equal(a.seq, 1);
    assert.equal(a.prev, GENESIS);
    assert.equal(b.seq, 2);
    assert.equal(b.prev, a.hash);
    const lines = readLines(dir);
    assert.equal(lines.length, 2);
    assert.equal(verifyChain(lines).intact, true);
    assert.equal(existsSync(join(dir, ".toolmark", "ledger.lock")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("held lock throws LockError and writes nothing", () => {
  const dir = tmp();
  try {
    mkdirSync(join(dir, ".toolmark"));
    writeFileSync(join(dir, ".toolmark", "ledger.lock"), "");
    assert.throws(() => appendEntry(dir, "hook_event", { n: 1 }, { timeoutMs: 100, retryMs: 10 }), LockError);
    assert.deepEqual(readLines(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("planted fake secret values do not reach the ledger file", () => {
  const dir = tmp();
  try {
    const fake = "fake-pass-12345";
    const fakeTok = "ghp_FAKEFAKEFAKEFAKEFAKE1234";
    appendEntry(dir, "hook_event", { password: fake, cmd: `deploy API_TOKEN=${fake} ${fakeTok}` });
    const text = readFileSync(join(dir, ".toolmark", "ledger.jsonl"), "utf8");
    assert.equal(text.includes(fake), false);
    assert.equal(text.includes(fakeTok), false);
    assert.ok(text.includes("[REDACTED]"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("readLines returns [] when no ledger exists", () => {
  const dir = tmp();
  try {
    assert.deepEqual(readLines(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Feature: toolmark-core, Property 4: Appended chains verify
// Validates: Requirements 2.1, 2.3, 10.2, 10.3, 10.4
test("property: appended chains verify with seq 1..n and linked prev", () => {
  const safeStr = fc.string({ unit: fc.constantFrom(..."abcxyz 0123-_"), maxLength: 8 });
  const payload = fc.dictionary(
    fc.string({ unit: fc.constantFrom(..."abcxyz"), minLength: 1, maxLength: 4 }),
    fc.oneof(
      safeStr,
      fc.integer(),
      fc.double({ noNaN: true, noDefaultInfinity: true }),
      fc.boolean(),
      fc.constant(null),
      fc.array(safeStr, { maxLength: 3 }),
    ),
    { maxKeys: 4 },
  );
  fc.assert(
    fc.property(fc.array(payload, { maxLength: 6 }), (payloads) => {
      const dir = tmp();
      try {
        const written = payloads.map((p) => appendEntry(dir, "hook_event", p));
        const lines = readLines(dir);
        assert.equal(lines.length, payloads.length);
        const entries = lines.map((l) => JSON.parse(l));
        entries.forEach((e, i) => {
          assert.equal(e.seq, i + 1);
          assert.equal(e.prev, i === 0 ? GENESIS : entries[i - 1].hash);
          assert.equal(e.hash, written[i].hash);
        });
        const r = verifyChain(lines);
        assert.equal(r.intact, true);
        assert.equal(r.count, payloads.length);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }),
    { numRuns: 100 },
  );
});
