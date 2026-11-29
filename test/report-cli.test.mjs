import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { appendEntry } from "../src/append.mjs";
import { colorize, runVerify } from "../src/cli.mjs";
import { COMMANDS } from "../src/commands.mjs";
import { fingerprint, headSha } from "../src/tree.mjs";

const CLI = resolve("src/cli.mjs");
const ANSI = /\x1b\[/;

function git(dir, ...args) {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "tm-rcli-repo-"));
  const out = mkdtempSync(join(tmpdir(), "tm-rcli-cfg-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.invalid");
  git(dir, "config", "user.name", "tester");
  writeFileSync(join(dir, "readme.txt"), "fake\n");
  git(dir, "add", "readme.txt");
  git(dir, "commit", "-q", "-m", "init");
  const script = join(out, "ok.mjs");
  writeFileSync(script, "process.exit(0);\n");
  const argv = ["node", script];
  const configPath = join(out, "config.json");
  writeFileSync(
    configPath,
    JSON.stringify({ version: 1, timeoutSeconds: 30, allowlist: [argv], tasks: { 1: { type: "T-test", argv, passExitCode: 0 } } }),
  );
  const hook = appendEntry(dir, "hook_event", { event_name: "PostToolUse" });
  appendEntry(dir, "claim", {
    claimId: `c-${hook.seq}-1`,
    specPath: ".kiro/specs/s/tasks.md",
    taskId: "1",
    taskText: "fake task",
    time: new Date().toISOString(),
    baselineSha: headSha(dir),
    surface: "CLI",
    surfaceBasis: "inferred",
    tickSource: "task_update_hook",
    sources: ["task_update_hook"],
    seqAtTick: hook.seq,
  });
  appendEntry(dir, "tree_snapshot", { fingerprint: fingerprint(dir) });
  return { dir, configPath };
}

const cli = (args, env = {}) =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", shell: false, env: { ...process.env, ...env } });

test("verify ends with the summary line, then the hint", async () => {
  const { dir, configPath } = setup();
  const lines = [];
  const code = await runVerify({ root: dir, configPath, stdin: Readable.from(["YES\n"]), isTTY: true, write: (s) => lines.push(s) });
  assert.equal(code, 0);
  const n = lines.length;
  assert.match(lines[n - 2], /^Open items before merge: 0 {2}PROVEN=1 NOT_PROVEN=0 CONTRADICTED=0 UNKNOWN=0/);
  assert.match(lines[n - 1], /^No open items\. Run `node src\/cli\.mjs report`/);
});

test("unapproved run says nothing was run and still prints the summary", () => {
  const { dir, configPath } = setup();
  const r = cli(["verify", "--root", dir, "--config", configPath]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Nothing was run/);
  const out = r.stdout.trim().split("\n");
  assert.match(out[out.length - 2], /^Open items before merge: 1 /);
  assert.match(out[out.length - 1], /^Next step: .*`node src\/cli\.mjs report`/);
});

test("NO_COLOR and piped stdout give no ANSI escape; colorize is a no-op then", () => {
  const { dir, configPath } = setup();
  assert.doesNotMatch(cli(["verify", "--root", dir, "--config", configPath], { NO_COLOR: "1" }).stdout, ANSI);
  assert.doesNotMatch(cli(["verify", "--root", dir, "--config", configPath]).stdout, ANSI);
  assert.equal(colorize("x", "33", { NO_COLOR: "1" }, true), "x");
  assert.equal(colorize("x", "33", {}, false), "x");
  assert.match(colorize("x", "33", {}, true), ANSI);
});

test("report subcommand writes both files and prints the Open_Items_Line", () => {
  const { dir } = setup();
  const r = cli(["report", "--root", dir]);
  assert.ok(existsSync(join(dir, ".toolmark", "report.md")));
  assert.ok(existsSync(join(dir, ".toolmark", "report.html")));
  assert.match(r.stdout, /Open items before merge: 1 /);
});

test("usage lists report and every command", () => {
  const r = cli(["nope"]);
  assert.equal(r.status, 1);
  for (const c of COMMANDS) assert.ok(r.stderr.includes(c), c);
  assert.ok(r.stderr.includes("report"));
});
