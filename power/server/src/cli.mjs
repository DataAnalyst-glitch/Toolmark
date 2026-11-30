// Owner commands: verify, ledger-verify, head, report, allow (design: Verify flow, Ledger).
// Started only by the owner in a terminal. Never called from a hook. No shell is used.
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { askApproval } from "./approval.mjs";
import { runAllow } from "./allow.mjs";
import { runInit } from "./init.mjs";
import { pathToFileURL } from "node:url";
import { appendEntry, readLines } from "./append.mjs";
import { sha256Hex } from "./canon.mjs";
import { defaultConfigPath, isAllowed, loadConfig, resolveVerifier } from "./config.mjs";
import { baselineRun, REASONS } from "./beforeafter.mjs";
import { testHeld } from "./ownertests.mjs";
import { buildClaim, diffTicks } from "./extract.mjs";
import { COMMANDS } from "./commands.mjs";
import { buildInput } from "./inputs.mjs";
import { parseEntry, verifyChain } from "./ledger.mjs";
import { withLock } from "./lock.mjs";
import { checkFile, runTest } from "./run.mjs";
import { parseTasks } from "./tasks.mjs";
import { changedSince, fingerprint, headSha } from "./tree.mjs";
import { decide } from "./verdict.mjs";
import { runReport } from "./report/command.mjs";
import { summarize, verifySummaryLine, withPositions } from "./report/summary.mjs";

const posix = (p) => p.replace(/\\/g, "/");
const TEST_OR_CONFIG = /(^|\/)(tests?|__tests__)\/|\.test\.|\.spec\.|(^|\/)package\.json$|\.config\.[^/]*$/;

function readEntries(root) {
  const out = [];
  for (const line of readLines(root)) {
    try {
      out.push(parseEntry(line));
    } catch {
      // a broken line is reported by ledger-verify
    }
  }
  return out;
}

function readGaps(root) {
  try {
    return readFileSync(join(root, ".toolmark", "gaps.jsonl"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

/** Colour for the two summary lines only. No-op when NO_COLOR is non-empty or stdout is not a terminal. */
export function colorize(s, code, env = process.env, isTTY = Boolean(process.stdout.isTTY)) {
  if ((env.NO_COLOR ?? "") !== "" || !isTTY) return s;
  return `\x1b[${code}m${s}\x1b[0m`;
}

function writeSummary(root, write) {
  const summary = summarize(withPositions(readLines(root)));
  const { line, hint } = verifySummaryLine(summary);
  write(colorize(line, summary.n > 0 ? "33" : "32"));
  write(colorize(hint, "36"));
}

/** Fallback extraction (D3): compare tasks.md with the last tasks_snapshot, claims get tick_source tasks_md_diff. */
function extractDiff(root) {
  const specs = join(root, ".kiro", "specs");
  let dirs = [];
  try {
    dirs = readdirSync(specs, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return;
  }
  mkdirSync(join(root, ".toolmark"), { recursive: true });
  for (const d of dirs) {
    const abs = join(specs, d.name, "tasks.md");
    if (!existsSync(abs)) continue;
    const rel = posix(relative(root, abs));
    withLock(join(root, ".toolmark", "tasks.lock"), () => {
      const text = readFileSync(abs, "utf8");
      const tasks = parseTasks(text);
      if (tasks.length === 0) return;
      const entries = readEntries(root);
      const snap = [...entries].reverse().find((e) => e.type === "tasks_snapshot" && e.payload.specPath === rel);
      const hash = sha256Hex(text);
      if (snap && snap.payload.hash === hash) return;
      const known = new Set(entries.filter((e) => e.type === "claim").map((e) => e.payload.claimId));
      const ticks = snap ? diffTicks(snap.payload.tasks, tasks) : [];
      const baselineSha = ticks.length > 0 ? headSha(root) : null;
      const seqAtTick = entries.length > 0 ? entries[entries.length - 1].seq : 0;
      for (const t of ticks) {
        const claim = buildClaim(t, {
          time: new Date().toISOString(),
          baselineSha,
          seqAtTick,
          specPath: rel,
          tickSource: "tasks_md_diff",
          envNames: [],
        });
        if (!known.has(claim.claimId)) appendEntry(root, "claim", claim);
      }
      appendEntry(root, "tasks_snapshot", { specPath: rel, hash, tasks });
    });
  }
}

const confirm = (stdin, write) =>
  askApproval({ stdin, isTTY: true, write, prompt: "Type YES (capital letters) to run the commands above: " });

const TESTS_CHANGED_REASON = "git could not report changed files for this baseline";

function cachedChangedSince(root, sha, cache) {
  if (!cache.has(sha)) cache.set(sha, changedSince(root, sha));
  return cache.get(sha);
}

/** Test and config files changed since the baseline, from the same git call as the preview. */
export function collectTestsChanged(root, baselineSha, cache = new Map()) {
  const ch = cachedChangedSince(root, baselineSha, cache);
  if (ch === null) return { testsChanged: null, testsChangedReason: TESTS_CHANGED_REASON };
  const tracked = ch.tracked
    .filter((c) => TEST_OR_CONFIG.test(c.path))
    .map((c) => ({ status: c.status, path: c.path }));
  const untracked = ch.untracked
    .filter((u) => TEST_OR_CONFIG.test(u))
    .map((u) => ({ status: "untracked", path: u }));
  return { testsChanged: [...tracked, ...untracked] };
}

function preview(plan, root, timeoutSeconds, write, changedCache = new Map()) {
  write("Dry run preview (nothing has run yet)");
  const shown = new Set();
  for (const p of plan) {
    const v = p.verifier;
    const what = v.type === "T-file" ? `file check: ${v.path}` : `command: ${JSON.stringify(v.argv)}`;
    write(`- ${p.claim.claimId} (task ${p.claim.taskId}) ${what}`);
    write(`  cwd: ${root}  timeout: ${timeoutSeconds}s`);
    const sha = p.claim.baselineSha;
    if (v.type === "T-test" && sha) {
      write(`  baseline run: same command in a temporary worktree of ${String(sha).slice(0, 7)}, outside the repository`);
    }
    if (!sha || shown.has(sha)) continue;
    shown.add(sha);
    const ch = cachedChangedSince(root, sha, changedCache);
    if (ch === null) {
      write(`  changes since ${sha}: unknown (git failed)`);
      continue;
    }
    const tracked = ch.tracked.filter((c) => TEST_OR_CONFIG.test(c.path));
    const untracked = ch.untracked.filter((u) => TEST_OR_CONFIG.test(u));
    write(`  test and config files changed since ${sha}:`);
    if (tracked.length + untracked.length === 0) write("    none");
    for (const c of tracked) write(`    ${c.status} ${c.path}`);
    for (const u of untracked) write(`    untracked ${u}`);
  }
}

/**
 * opts: { root, configPath, stdin, isTTY, write }. Returns the exit code.
 * Non-TTY stdin is never treated as approval.
 */
export async function runVerify(opts = {}) {
  const root = resolve(opts.root ?? process.cwd());
  const write = opts.write ?? ((s) => process.stdout.write(s + "\n"));
  const stdin = opts.stdin ?? process.stdin;
  const isTTY = opts.isTTY ?? Boolean(process.stdin.isTTY);

  extractDiff(root);

  const loaded = loadConfig(opts.configPath ?? defaultConfigPath(root), { root });
  if (!loaded.ok) {
    for (const e of loaded.errors) process.stderr.write(`config error: ${e}\n`);
    return 1;
  }
  const config = loaded.config;

  const entries = readEntries(root);
  const done = new Set(entries.filter((e) => e.type === "verdict").map((e) => e.payload.claimId));
  const claims = entries.filter((e) => e.type === "claim" && !done.has(e.payload.claimId)).map((e) => e.payload);
  if (claims.length === 0) {
    write("No claims without a verdict. Nothing was run.");
    writeSummary(root, write);
    return 0;
  }
  const changedCache = new Map();
  const plan = claims.map((claim) => ({ claim, verifier: resolveVerifier(config, claim.taskId) }));
  const toRun = plan.filter((p) => p.verifier !== null);

  if (toRun.length > 0) {
    preview(toRun, root, config.timeoutSeconds, write, changedCache);
    const approved = isTTY ? await confirm(stdin, (s) => process.stdout.write(s)) : false;
    if (!approved) {
      appendEntry(root, "run_not_approved", {
        reason: isTTY ? "owner did not type YES" : "stdin is not a terminal",
        claimIds: toRun.map((p) => p.claim.claimId),
      });
      write("\nNot approved. Nothing was run and no verdict was recorded.");
      writeSummary(root, write);
      return 1;
    }
  }

  const currentFp = fingerprint(root);
  const cache = new Map();
  const baselineCache = new Map();
  const runBaseline = opts.baselineRun ?? baselineRun;
  /** FR-21 wrapper: annotation only, never an input to the Verdict. */
  const baselineFor = async ({ current, verifier, sha, testsChanged, timeoutMs }) => {
    if (current !== "passed") return { beforeAfter: "not_run", beforeAfterReason: REASONS.current_not_passed };
    if (!isAllowed(config, verifier.argv)) return { beforeAfter: "not_run", beforeAfterReason: REASONS.argv_not_allowed };
    if (typeof sha !== "string" || sha.length === 0) return { beforeAfter: "not_run", beforeAfterReason: REASONS.no_baseline_sha };
    const key = JSON.stringify([verifier.argv, sha, verifier.passExitCode]);
    if (!baselineCache.has(key)) {
      baselineCache.set(
        key,
        await runBaseline({ root, sha, argv: verifier.argv, passExitCode: verifier.passExitCode, timeoutMs, testsChanged, ...(opts.tmpRoot ? { tmpRoot: opts.tmpRoot } : {}) }),
      );
    }
    return baselineCache.get(key);
  };
  for (const { claim, verifier } of plan) {
    let result = null;
    const evidenceIds = [];
    if (verifier) {
      const evidenceId = `e-${claim.claimId}-run`;
      let run;
      let baseline = null;
      let held = null;
      let source = "independent_test_run";
      let resource = "";
      if (verifier.type === "T-file") {
        source = "git";
        resource = verifier.path;
        run = checkFile(root, claim.baselineSha, verifier.path);
      } else if (!isAllowed(config, verifier.argv)) {
        resource = JSON.stringify(verifier.argv);
        appendEntry(root, "run_refused", { claimId: claim.claimId, argv: verifier.argv, reason: "argv not on allowlist" });
        run = { result: "could_not_run", startedAt: new Date().toISOString(), output: "refused: argv not on allowlist" };
      } else {
        resource = JSON.stringify(verifier.argv);
        const key = JSON.stringify([verifier.argv, verifier.passExitCode]);
        if (!cache.has(key)) cache.set(key, await runTest(verifier, { cwd: root, timeoutMs: config.timeoutSeconds * 1000 }));
        run = cache.get(key);
        held = { testHeld: testHeld(verifier.argv, config.ownerTests ?? [], process.platform === "win32") };
        const tc = collectTestsChanged(root, claim.baselineSha, changedCache);
        baseline = await baselineFor({
          current: run.result,
          verifier,
          sha: claim.baselineSha,
          testsChanged: tc.testsChanged,
          timeoutMs: config.timeoutSeconds * 1000,
        });
      }
      result = run.result;
      evidenceIds.push(evidenceId);
      appendEntry(root, "finding", {
        evidenceId,
        source,
        time: run.startedAt,
        resource,
        basis: "observed",
        explanation: `owner-side ${verifier.type} run for task ${claim.taskId}: result ${run.result}`,
        claimId: claim.claimId,
        result: run.result,
        argv: run.argv ?? verifier.argv ?? null,
        exitCode: run.exitCode ?? null,
        durationMs: run.durationMs ?? null,
        output: run.output ?? null,
        ...collectTestsChanged(root, claim.baselineSha, changedCache),
        ...(baseline ?? {}),
        ...(held ?? {}),
      });
    }
    const od = config.tasks && Object.hasOwn(config.tasks, claim.taskId) ? config.tasks[claim.taskId] : null;
    const out = decide(
      buildInput(claim, {
        verifier,
        result,
        entries,
        gaps: readGaps(root),
        currentFp,
        ownerDecision: od && od.ownerDecision === true ? { promptMatch: od.promptMatch } : null,
        evidenceIds,
      }),
    );
    appendEntry(root, "verdict", { claimId: claim.claimId, taskId: claim.taskId, ...out });
    write(`${claim.claimId}  ${out.verdict}${out.reasonCode ? ` (${out.reasonCode})` : ""}  ${out.reasonText}`);
  }
  writeSummary(root, write);
  return 0;
}

function ledgerVerify(root, write) {
  const r = verifyChain(readLines(root));
  if (r.intact) {
    write(`Ledger chain intact: ${r.count} entries (tamper-evident check, not tamper-proof).`);
    return 0;
  }
  write(`Ledger chain broken at seq ${r.firstBrokenSeq}.`);
  return 1;
}

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") o.root = argv[++i];
    else if (argv[i] === "--config") o.config = argv[++i];
    else if (argv[i] === "--spec") o.spec = argv[++i];
    else o._.push(argv[i]);
  }
  return o;
}

export async function main(argv) {
  const o = parseArgs(argv);
  const root = resolve(o.root ?? process.cwd());
  const write = (s) => process.stdout.write(s + "\n");
  try {
    switch (o._[0]) {
      case "verify":
        return await runVerify({ root, configPath: o.config, write });
      case "ledger-verify":
        return ledgerVerify(root, write);
      case "head":
        write(verifyChain(readLines(root)).headHash);
        return 0;
      case "report":
        return runReport({ root });
      case "allow":
        return await runAllow({ root, claimId: o._[1], stdin: process.stdin, isTTY: Boolean(process.stdin.isTTY), write });
      case "init":
        return await runInit({ root, spec: o.spec, configPath: o.config, stdin: process.stdin, isTTY: Boolean(process.stdin.isTTY), write });
      default:
        process.stderr.write(`usage: node src/cli.mjs <${COMMANDS.join("|")}> [--root dir] [--config file]\n`);
        return 1;
    }
  } catch (err) {
    process.stderr.write(`toolmark: ${err?.name ?? "Error"}: ${err?.message ?? err}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
