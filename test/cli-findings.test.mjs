import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { readLines } from "../src/append.mjs";
import { runVerify } from "../src/cli.mjs";
import { handleEvent } from "../src/collector.mjs";
import { parseEntry } from "../src/ledger.mjs";

function git(dir, ...args) {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
}

/** Temp repo with one ticked task "1" (claim from collector events) and a config outside the repo. */
function setup(verifier, extra = {}, preFiles = {}) {
  const dir = mkdtempSync(join(tmpdir(), "tm-findings-repo-"));
  const cfgDir = mkdtempSync(join(tmpdir(), "tm-findings-cfg-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.invalid");
  git(dir, "config", "user.name", "tester");
  mkdirSync(join(dir, ".kiro", "specs", "s"), { recursive: true });
  writeFileSync(join(dir, "readme.txt"), "fake\n");
  git(dir, "add", "readme.txt");
  git(dir, "commit", "-q", "-m", "init");
  for (const [name, body] of Object.entries(preFiles)) writeFileSync(join(dir, name), body);
  const tasks = join(dir, ".kiro", "specs", "s", "tasks.md");
  writeFileSync(tasks, "- [ ] 1. fake task\n");
  const send = (e) => assert.equal(handleEvent(JSON.stringify(e), dir, { env: { KIRO_SESSION_ID: "x" } }).exitCode, 0);
  send({ hook_event_name: "PostTaskExec", spec_name: "s", task_name: "1. fake task", task_success: false });
  writeFileSync(tasks, "- [x] 1. fake task\n");
  send({ hook_event_name: "PostTaskExec", spec_name: "s", task_name: "1. fake task", task_success: true });
  send({ hook_event_name: "Stop" });
  const configPath = join(cfgDir, "config.json");
  writeFileSync(
    configPath,
    JSON.stringify({
      version: 1,
      timeoutSeconds: 30,
      allowlist: extra.allowlist ?? [],
      ...extra.top,
      tasks: { 1: verifier },
    }),
  );
  return { dir, configPath };
}

async function verify({ dir, configPath }) {
  const code = await runVerify({ root: dir, configPath, stdin: Readable.from(["YES\n"]), isTTY: true, write() {} });
  const entries = readLines(dir).map(parseEntry);
  return {
    code,
    finding: entries.find((e) => e.type === "finding")?.payload,
    verdict: entries.find((e) => e.type === "verdict")?.payload,
  };
}

test("T-file, file present: PROVEN, finding has argv null and exitCode null", async () => {
  const s = setup({ type: "T-file", path: "made.txt" }, {}, { "made.txt": "x\n" });
  const r = await verify(s);
  assert.equal(r.code, 0);
  assert.equal(r.verdict.verdict, "PROVEN");
  assert.equal(r.finding.argv, null);
  assert.equal(r.finding.exitCode, null);
});

test("T-file, file absent: CONTRADICTED", async () => {
  const s = setup({ type: "T-file", path: "made.txt" });
  const r = await verify(s);
  assert.equal(r.code, 0);
  assert.equal(r.verdict.verdict, "CONTRADICTED");
});

test("T-test with a missing command: UNKNOWN CAPTURE_INCOMPLETE, no throw", async () => {
  const argv = ["toolmark-no-such-command-xyz"];
  const s = setup({ type: "T-test", argv, passExitCode: 0 }, { allowlist: [argv] });
  const r = await verify(s);
  assert.equal(r.code, 0);
  assert.equal(r.verdict.verdict, "UNKNOWN");
  assert.equal(r.verdict.reasonCode, "CAPTURE_INCOMPLETE");
  assert.equal(r.finding.result, "could_not_run");
  assert.equal(r.finding.exitCode, null);
});

test("T-test that exceeds timeoutSeconds 1: UNKNOWN CAPTURE_INCOMPLETE, no throw", async () => {
  const argv = [process.execPath, "-e", "setTimeout(()=>{}, 10000)"];
  const s = setup({ type: "T-test", argv, passExitCode: 0 }, { allowlist: [argv], top: { timeoutSeconds: 1 } });
  const r = await verify(s);
  assert.equal(r.code, 0);
  assert.equal(r.verdict.verdict, "UNKNOWN");
  assert.equal(r.verdict.reasonCode, "CAPTURE_INCOMPLETE");
  assert.equal(r.finding.result, "could_not_run");
});
