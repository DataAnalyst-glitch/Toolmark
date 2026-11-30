import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  rmdirSync,
  statSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runTest, safePath } from "./run.mjs";

export const REASONS = Object.freeze({
  worktree_failed: "worktree_failed",
  link_failed: "link_failed",
  copy_failed: "copy_failed",
  timeout: "timeout",
  argv_not_allowed: "argv_not_allowed",
  current_not_passed: "current_not_passed",
  no_baseline_sha: "no_baseline_sha",
  run_failed: "run_failed",
});

/** Truth table: (passed, failed) -> fail_to_pass; (passed, passed) -> pass_to_pass; else null. */
export function mapBeforeAfter(current, baseline) {
  if (current !== "passed") return null;
  if (baseline === "failed") return "fail_to_pass";
  if (baseline === "passed") return "pass_to_pass";
  return null;
}

const notRun = (reason) => ({ beforeAfter: "not_run", beforeAfterReason: reason });

function git(cwd, args) {
  try {
    const r = spawnSync("git", args, { cwd, shell: false, windowsHide: true, stdio: "ignore" });
    return !r.error && r.status === 0;
  } catch {
    return false;
  }
}

const attempt = (fn) => {
  try {
    fn();
  } catch {
    /* each cleanup step is independent */
  }
};

/**
 * Run the verifier a second time in a temporary detached worktree of `sha`.
 * Never throws. Returns { beforeAfter, beforeAfterReason? }.
 */
export async function baselineRun(opts = {}) {
  const { root, sha, argv, passExitCode, timeoutMs, testsChanged, inject, tmpRoot } = opts;
  let tmp = null;
  let wt = null;
  let linkPath = null;
  let worktreeAdded = false;
  let reason = REASONS.run_failed;
  const injected = (step) => {
    if (inject && inject.after === step) throw new Error(`injected failure after ${step}`);
  };
  try {
    if (typeof root !== "string" || root.length === 0 || typeof sha !== "string" || sha.length === 0 || sha.startsWith("-")) {
      return notRun(REASONS.no_baseline_sha);
    }
    reason = REASONS.worktree_failed;
    tmp = mkdtempSync(join(typeof tmpRoot === "string" && tmpRoot.length > 0 ? tmpRoot : tmpdir(), "toolmark-ba-"));
    wt = join(tmp, "wt");
    worktreeAdded = true; // cleanup below is safe even if add fails midway
    if (!git(root, ["worktree", "add", "--detach", wt, sha])) return notRun(REASONS.worktree_failed);
    injected("worktree");

    reason = REASONS.copy_failed;
    if (Array.isArray(testsChanged)) {
      for (const c of testsChanged) {
        if (!c || c.status === "D") continue;
        const src = safePath(root, c.path);
        const dst = safePath(wt, c.path);
        if (src === null || dst === null) continue;
        let isFile = false;
        try {
          isFile = statSync(src).isFile();
        } catch {
          isFile = false;
        }
        if (!isFile) continue;
        mkdirSync(dirname(dst), { recursive: true });
        copyFileSync(src, dst);
      }
    }
    injected("copy");

    reason = REASONS.link_failed;
    const nm = join(root, "node_modules");
    if (existsSync(nm)) {
      linkPath = join(wt, "node_modules");
      symlinkSync(nm, linkPath, process.platform === "win32" ? "junction" : "dir");
    }
    injected("link");

    reason = REASONS.run_failed;
    const run = await runTest({ argv, passExitCode }, { cwd: wt, timeoutMs });
    if (run.result === "failed") return { beforeAfter: mapBeforeAfter("passed", "failed") };
    if (run.result === "passed") return { beforeAfter: mapBeforeAfter("passed", "passed") };
    return notRun(/timed out/.test(run.output ?? "") ? REASONS.timeout : REASONS.run_failed);
  } catch {
    return notRun(reason);
  } finally {
    // 1. the link entry itself, never recursive and never through the link
    if (linkPath !== null) {
      attempt(() => {
        try {
          lstatSync(linkPath);
        } catch {
          return;
        }
        try {
          unlinkSync(linkPath);
        } catch {
          rmdirSync(linkPath);
        }
      });
    }
    // 2. the worktree
    if (worktreeAdded && wt !== null) attempt(() => git(root, ["worktree", "remove", "--force", wt]));
    // 3. the temp dir (the link is already gone, so nothing real is reachable)
    if (tmp !== null) {
      attempt(() => {
        // never recurse while a link into the real node_modules might remain
        if (linkPath !== null) {
          try {
            lstatSync(linkPath);
            return;
          } catch {
            /* link is gone */
          }
        }
        rmSync(tmp, { recursive: true, force: true });
      });
    }
    // 4. stale admin entries
    if (worktreeAdded) attempt(() => git(root, ["worktree", "prune"]));
  }
}
