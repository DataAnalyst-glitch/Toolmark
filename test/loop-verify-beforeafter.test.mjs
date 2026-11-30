import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { appendEntry, readLines } from "../src/append.mjs";
import { runVerify } from "../src/cli.mjs";
import { parseEntry } from "../src/ledger.mjs";
import { fingerprint, headSha } from "../src/tree.mjs";

// A nested `node --test` (the real baseline run) must not act as a reporting child.
delete process.env.NODE_TEST_CONTEXT;

const CLI = resolve("src/cli.mjs");

function git(dir, ...args) {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

/** Temp repo with claim 1 (T-test) and claim 2 (T-file). The verifier script lives outside the repo. */
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "tm-lvba-repo-"));
  const out = mkdtempSync(join(tmpdir(), "tm-lvba-cfg-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.invalid");
  git(dir, "config", "user.name", "tester");
  git(dir, "config", "commit.gpgsign", "false");
  writeFileSync(join(dir, "readme.txt"), "fake\n");
  git(dir, "add", "readme.txt");
  git(dir, "commit", "-q", "-m", "init");
  const script = join(out, "ok.mjs");
  writeFileSync(script, "process.exit(0);\n");
  const argv = ["node", script];
  const configPath = join(out, "config.json");
  writeFileSync(
    configPath,
    JSON.stringify({
      version: 1,
      timeoutSeconds: 30,
      allowlist: [argv],
      tasks: { 1: { type: "T-test", argv, passExitCode: 0 }, 2: { type: "T-file", path: "readme.txt" } },
    }),
  );
  const hook = appendEntry(dir, "hook_event", { event_name: "PostToolUse" });
  const sha = headSha(dir);
  for (const taskId of ["1", "2"]) {
    appendEntry(dir, "claim", {
      claimId: `c-${hook.seq}-${taskId}`,
      specPath: ".kiro/specs/s/tasks.md",
      taskId,
      taskText: "fake task",
      time: new Date().toISOString(),
      baselineSha: sha,
      surface: "CLI",
      surfaceBasis: "inferred",
      tickSource: "task_update_hook",
      sources: ["task_update_hook"],
      seqAtTick: hook.seq,
    });
  }
  appendEntry(dir, "tree_snapshot", { fingerprint: fingerprint(dir) });
  return { dir, configPath, sha };
}

const approve = (dir, configPath, extra = {}) => {
  const lines = [];
  return runVerify({ root: dir, configPath, stdin: Readable.from(["YES\n"]), isTTY: true, tmpRoot: TMP_ROOT, write: (s) => lines.push(s), ...extra }).then(
    (code) => ({ code, lines }),
  );
};
const entriesOf = (dir) => readLines(dir).map(parseEntry);
const TMP_ROOT = mkdtempSync(join(tmpdir(), "tm-lvba-root-"));
process.on("exit", () => rmSync(TMP_ROOT, { recursive: true, force: true }));
const baTemps = () => readdirSync(TMP_ROOT).filter((n) => n.startsWith("toolmark-ba-"));

test("finding carries beforeAfter for T-test and not for T-file", async () => {
  const { dir, configPath } = setup();
  const calls = [];
  const stub = async (o) => {
    calls.push(o);
    return { beforeAfter: "pass_to_pass" };
  };
  const { code } = await approve(dir, configPath, { baselineRun: stub });
  assert.equal(code, 0);
  const findings = entriesOf(dir).filter((e) => e.type === "finding").map((e) => e.payload);
  const t1 = findings.find((f) => f.claimId.endsWith("-1"));
  const t2 = findings.find((f) => f.claimId.endsWith("-2"));
  assert.equal(t1.beforeAfter, "pass_to_pass");
  assert.equal(Object.hasOwn(t2, "beforeAfter"), false);
  assert.equal(Object.hasOwn(t2, "beforeAfterReason"), false);
  assert.equal(calls.length, 1);
});

test("Verdict is identical with the baseline step stubbed to not_run", async () => {
  const a = setup();
  const b = setup();
  await approve(a.dir, a.configPath); // real baseline run
  await approve(b.dir, b.configPath, { baselineRun: async () => ({ beforeAfter: "not_run", beforeAfterReason: "run_failed" }) });
  const pick = (dir) =>
    entriesOf(dir)
      .filter((e) => e.type === "verdict")
      .map((e) => ({ taskId: e.payload.taskId, verdict: e.payload.verdict, reasonCode: e.payload.reasonCode, reasonText: e.payload.reasonText }));
  assert.deepEqual(pick(a.dir), pick(b.dir));
  const real = entriesOf(a.dir).find((e) => e.type === "finding" && e.payload.claimId.endsWith("-1")).payload;
  assert.ok(["pass_to_pass", "fail_to_pass", "not_run"].includes(real.beforeAfter));
});

test("a not-passed current result gives not_run with current_not_passed and no baseline call", async () => {
  const { dir, configPath } = setup();
  const failing = join(mkdtempSync(join(tmpdir(), "tm-lvba-f-")), "fail.mjs");
  writeFileSync(failing, "process.exit(1);\n");
  const argv = ["node", failing];
  writeFileSync(
    configPath,
    JSON.stringify({ version: 1, timeoutSeconds: 30, allowlist: [argv], tasks: { 1: { type: "T-test", argv, passExitCode: 0 } } }),
  );
  let called = 0;
  await approve(dir, configPath, { baselineRun: async () => (called++, { beforeAfter: "pass_to_pass" }) });
  const f = entriesOf(dir).find((e) => e.type === "finding" && e.payload.claimId.endsWith("-1")).payload;
  assert.equal(f.beforeAfter, "not_run");
  assert.equal(f.beforeAfterReason, "current_not_passed");
  assert.equal(called, 0);
});

test("piped YES runs nothing: no worktree and no temp dir appear", () => {
  const { dir, configPath } = setup();
  const before = baTemps().length;
  const r = spawnSync(process.execPath, [CLI, "verify", "--root", dir, "--config", configPath], { encoding: "utf8", input: "YES\n", shell: false });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(git(dir, "worktree", "list").trim().split(/\r?\n/).filter(Boolean).length, 1);
  assert.equal(baTemps().length, before);
  assert.ok(!entriesOf(dir).some((e) => e.type === "finding"));
});

test("preview prints the baseline line for T-test only, before the prompt", async () => {
  const { dir, configPath, sha } = setup();
  const lines = [];
  await approve(dir, configPath, { baselineRun: async () => ({ beforeAfter: "not_run", beforeAfterReason: "run_failed" }) }).then((r) =>
    lines.push(...r.lines),
  );
  const want = `  baseline run: same command in a temporary worktree of ${sha.slice(0, 7)}, outside the repository`;
  const idx = lines.indexOf(want);
  assert.ok(idx > 0, lines.join("\n"));
  assert.equal(lines.filter((l) => l.startsWith("  baseline run:")).length, 1);
  const firstVerdict = lines.findIndex((l) => /\s(PROVEN|CONTRADICTED|NOT_PROVEN|UNKNOWN)/.test(l));
  assert.ok(idx < firstVerdict);
});
