import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path, { isAbsolute, resolve, sep } from "node:path";
import { redact } from "./redact.mjs";
import { changedSince } from "./tree.mjs";

const MAX_OUTPUT = 64 * 1024;

/** 'passed' iff the exit code equals the pass code, else 'failed'. */
export function classifyExit(code, passCode) {
  return code === passCode ? "passed" : "failed";
}

/**
 * Resolve `p` under `root`. Returns the absolute path, or null when `p` is not a
 * non-empty string, is absolute or has a drive prefix, contains a NUL byte,
 * climbs above root at any point, or resolves to root itself.
 */
export function safePath(root, p) {
  if (typeof root !== "string" || root.length === 0) return null;
  if (typeof p !== "string" || p.length === 0 || p.includes("\0")) return null;
  if (isAbsolute(p) || /^[a-zA-Z]:/.test(p) || p.startsWith("/") || p.startsWith("\\")) return null;
  let depth = 0;
  for (const seg of p.split(/[\\/]+/)) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      depth -= 1;
      if (depth < 0) return null;
    } else {
      depth += 1;
    }
  }
  if (depth === 0) return null;
  const rootAbs = resolve(root);
  const full = resolve(rootAbs, p);
  const prefix = rootAbs.endsWith(sep) ? rootAbs : rootAbs + sep;
  return full.startsWith(prefix) ? full : null;
}

const nowIso = () => new Date().toISOString();
const START_HINT =
  'command not found or not runnable without a shell; on Windows use node directly (e.g. ["node","--test"]) instead of npm/.cmd files';
const startFailure = (e) =>
  `start failure: ${e && e.code ? e.code : "error"}` +
  (e && (e.code === "ENOENT" || e.code === "EINVAL") ? `\n${START_HINT}` : "");

function killTree(child) {
  try {
    if (process.platform === "win32") {
      const k = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { shell: false, windowsHide: true, stdio: "ignore" });
      k.on("error", () => {});
    } else {
      process.kill(-child.pid, "SIGKILL");
    }
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      /* ignore */
    }
  }
}

/**
 * Run a T-test verifier. v = { argv, passExitCode }.
 * opts = { cwd, timeoutMs } (timeoutSeconds also accepted).
 * Timeout or start failure gives 'could_not_run', never 'failed'.
 */
export function runTest(v, opts = {}) {
  const startedAt = nowIso();
  const t0 = Date.now();
  const argv = v && Array.isArray(v.argv) ? v.argv : null;
  const base = { argv: argv ?? undefined, startedAt };
  const fail = (output) =>
    Promise.resolve({ result: "could_not_run", ...base, durationMs: Date.now() - t0, output: redact(output) });
  if (!argv || argv.length === 0 || argv.some((a) => typeof a !== "string" || a.length === 0)) {
    return fail("invalid argv");
  }
  const timeout = Number.isFinite(opts.timeoutMs)
    ? opts.timeoutMs
    : Number.isFinite(opts.timeoutSeconds)
      ? opts.timeoutSeconds * 1000
      : 120000;

  return new Promise((done) => {
    let out = "";
    let settled = false;
    const finish = (r) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      done({ ...r, ...base, durationMs: Date.now() - t0, output: redact(out).slice(0, MAX_OUTPUT) });
    };
    let child;
    let timer;
    let timedOut = false;
    try {
      // A parent `node --test` sets NODE_TEST_CONTEXT; with it a nested run exits 0 even on failure.
      const env = { ...process.env };
      delete env.NODE_TEST_CONTEXT;
      child = spawn(argv[0], argv.slice(1), {
        shell: false,
        cwd: opts.cwd,
        env,
        windowsHide: true,
        detached: process.platform !== "win32",
        stdio: ["ignore", "pipe", "pipe"],
      });
      // Own timer instead of spawn's `timeout` option: that internal timer is not
      // cleared when the process fails to start (ENOENT) and keeps Node alive.
      timer = setTimeout(() => {
        timedOut = true;
        killTree(child);
        child.stdout?.destroy();
        child.stderr?.destroy();
        out += "\ntimed out";
        finish({ result: "could_not_run" });
      }, timeout);
    } catch (e) {
      out = startFailure(e);
      finish({ result: "could_not_run" });
      return;
    }
    const collect = (d) => {
      if (out.length < MAX_OUTPUT) out += d.toString("utf8");
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("error", (e) => {
      out += `\n${startFailure(e)}`;
      child.stdout?.destroy();
      child.stderr?.destroy();
      finish({ result: "could_not_run" });
    });
    child.on("close", (code, signal) => {
      if (timedOut || signal !== null || code === null) {
        out += timedOut ? "\ntimed out" : "\nterminated by signal";
        finish({ result: "could_not_run" });
      } else {
        finish({ result: classifyExit(code, v.passExitCode), exitCode: code });
      }
    });
  });
}

/**
 * T-file check: is path `p` added, modified or untracked (and on disk) since `sha`?
 * present -> 'passed'; missing -> 'absent'; unsafe path, git failure, bad SHA -> 'could_not_run'.
 */
export function checkFile(root, sha, p) {
  const startedAt = nowIso();
  const t0 = Date.now();
  const make = (result, output) => ({ result, startedAt, durationMs: Date.now() - t0, output: redact(output) });
  const full = safePath(root, p);
  if (full === null) return make("could_not_run", "path rejected: outside repository root or invalid");
  const changes = changedSince(root, sha);
  if (changes === null) return make("could_not_run", "git failure or bad baseline SHA");
  const rel = path.posix.normalize(p.replace(/\\/g, "/"));
  const tracked = changes.tracked.find((c) => c.path === rel);
  const listed = (tracked && tracked.status !== "D") || changes.untracked.includes(rel);
  if (listed && existsSync(full)) return make("passed", `path present: ${rel}`);
  return make("absent", `path not present: ${rel}`);
}
