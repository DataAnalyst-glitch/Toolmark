import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync, utimesSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withLock, LockError } from "../src/lock.mjs";

function tmp() {
  return mkdtempSync(join(tmpdir(), "toolmark-lock-"));
}

test("lock is released after success and fn result is returned", () => {
  const dir = tmp();
  const p = join(dir, "l.lock");
  const r = withLock(p, () => {
    assert.ok(existsSync(p));
    return 42;
  });
  assert.equal(r, 42);
  assert.equal(existsSync(p), false);
  rmSync(dir, { recursive: true, force: true });
});

test("lock is released after fn throws", () => {
  const dir = tmp();
  const p = join(dir, "l.lock");
  assert.throws(() => withLock(p, () => { throw new Error("boom"); }), /boom/);
  assert.equal(existsSync(p), false);
  rmSync(dir, { recursive: true, force: true });
});

test("held lock gives LockError after timeout and is left in place", () => {
  const dir = tmp();
  const p = join(dir, "l.lock");
  writeFileSync(p, "");
  assert.throws(
    () => withLock(p, () => 1, { retryMs: 5, timeoutMs: 60, staleMs: 60000 }),
    (e) => e instanceof LockError && e.name === "LockError"
  );
  assert.ok(existsSync(p));
  rmSync(dir, { recursive: true, force: true });
});

test("nested acquisition of the same lock gives LockError", () => {
  const dir = tmp();
  const p = join(dir, "l.lock");
  withLock(p, () => {
    assert.throws(
      () => withLock(p, () => 1, { retryMs: 5, timeoutMs: 40, staleMs: 60000 }),
      LockError
    );
  });
  assert.equal(existsSync(p), false);
  rmSync(dir, { recursive: true, force: true });
});

test("stale lock is deleted once and recovered", () => {
  const dir = tmp();
  const p = join(dir, "l.lock");
  writeFileSync(p, "");
  const old = new Date(Date.now() - 20000);
  utimesSync(p, old, old);
  const r = withLock(p, () => "ok", { retryMs: 5, timeoutMs: 200 });
  assert.equal(r, "ok");
  assert.equal(existsSync(p), false);
  rmSync(dir, { recursive: true, force: true });
});
