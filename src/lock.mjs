import { openSync, closeSync, unlinkSync, statSync } from "node:fs";

export class LockError extends Error {
  constructor(message) {
    super(message);
    this.name = "LockError";
  }
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Run fn while holding an exclusive-create lock file. Synchronous.
 * opts: retryMs (default 25), timeoutMs (default 3000), staleMs (default 10000).
 * A lock older than staleMs is deleted once; then acquisition continues.
 * Throws LockError on timeout or on an unexpected acquisition error.
 */
export function withLock(lockPath, fn, opts = {}) {
  const retryMs = opts.retryMs ?? 25;
  const timeoutMs = opts.timeoutMs ?? 3000;
  const staleMs = opts.staleMs ?? 10000;
  const start = Date.now();
  let staleHandled = false;
  let fd = null;

  while (fd === null) {
    try {
      fd = openSync(lockPath, "wx");
    } catch (err) {
      if (err.code !== "EEXIST") {
        throw new LockError(`cannot create lock ${lockPath}: ${err.code ?? err.message}`);
      }
      if (!staleHandled) {
        try {
          const age = Date.now() - statSync(lockPath).mtimeMs;
          if (age > staleMs) {
            staleHandled = true;
            try {
              unlinkSync(lockPath);
            } catch {
              // another process may have removed it; retry below
            }
            continue;
          }
        } catch {
          // lock vanished between open and stat; retry immediately
          continue;
        }
      }
      if (Date.now() - start >= timeoutMs) {
        throw new LockError(`lock timeout after ${timeoutMs} ms: ${lockPath}`);
      }
      sleepSync(retryMs);
    }
  }

  try {
    return fn();
  } finally {
    try {
      closeSync(fd);
    } catch {
      // ignore
    }
    try {
      unlinkSync(lockPath);
    } catch {
      // ignore
    }
  }
}
