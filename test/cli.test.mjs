import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { appendEntry, readLines } from "../src/append.mjs";
import { runVerify } from "../src/cli.mjs";
import { parseEntry, verifyChain } from "../src/ledger.mjs";
import { fingerprint, headSha } from "../src/tree.mjs";

const CLI = resolve("src/cli.mjs");

function git(dir, ...args) {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
}

/** Temp repo with one claim (hook-sourced), a Stop snapshot, and an allowlisted marker command. */
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "tm-cli-repo-"));
  const out = mkdtempSync(join(tmpdir(), "tm-cli-cfg-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.invalid");
  git(dir, "config", "user.name", "tester");
  writeFileSync(join(dir, "readme.txt"), "fake\n");
  git(dir, "add", "readme.txt");
  git(dir, "commit", "-q", "-m", "init");
  const marker = join(out, "marker.txt");
  const script = join(out, "mark.mjs");
  writeFileSync(script, `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "ran");\n`);
  const argv = ["node", script];
  const configPath = join(out, "config.json");
  writeFileSync(
    configPath,
    JSON.stringify({
      version: 1,
      timeoutSeconds: 30,
      allowlist: [argv],
      tasks: { 1: { type: "T-test", argv, passExitCode: 0 } },
    }),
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
  return { dir, configPath, marker };
}

const cli = (args, input = "") =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", input, shell: false });
const types = (dir) => readLines(dir).map((l) => parseEntry(l).type);

test("piped stdin, even with YES, runs nothing and records run_not_approved", () => {
  const { dir, configPath, marker } = setup();
  for (const input of ["", "no\n", "YES\n"]) {
    const r = cli(["verify", "--root", dir, "--config", configPath], input);
    assert.equal(r.status, 1, r.stderr);
  }
  assert.equal(existsSync(marker), false);
  assert.ok(types(dir).includes("run_not_approved"));
  assert.ok(!types(dir).includes("verdict"));
});

test("invalid config exits 1 and runs nothing", () => {
  const { dir, configPath, marker } = setup();
  writeFileSync(configPath, JSON.stringify({ version: 2 }));
  const r = cli(["verify", "--root", dir, "--config", configPath], "YES\n");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /config error/);
  assert.equal(existsSync(marker), false);
});

test("approved run (terminal) runs the command and records finding and PROVEN verdict", async () => {
  const { dir, configPath, marker } = setup();
  const lines = [];
  const code = await runVerify({
    root: dir,
    configPath,
    stdin: Readable.from(["YES\n"]),
    isTTY: true,
    write: (s) => lines.push(s),
  });
  assert.equal(code, 0);
  assert.equal(readFileSync(marker, "utf8"), "ran");
  const entries = readLines(dir).map(parseEntry);
  assert.ok(entries.some((e) => e.type === "finding" && e.payload.basis === "observed"));
  const v = entries.find((e) => e.type === "verdict");
  assert.equal(v.payload.verdict, "PROVEN");
  assert.ok(lines.join("\n").includes("Dry run preview"));
});

test("terminal answer other than YES runs nothing", async () => {
  const { dir, configPath, marker } = setup();
  const code = await runVerify({ root: dir, configPath, stdin: Readable.from(["yes\n"]), isTTY: true, write() {} });
  assert.equal(code, 1);
  assert.equal(existsSync(marker), false);
  assert.ok(types(dir).includes("run_not_approved"));
});

test("ledger-verify exits 0 on an intact ledger and prints the count", () => {
  const { dir } = setup();
  const r = cli(["ledger-verify", "--root", dir]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /intact: 3 entries/);
});

test("head prints the head hash", () => {
  const { dir } = setup();
  const r = cli(["head", "--root", dir]);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), verifyChain(readLines(dir)).headHash);
});

test("ledger-verify exits 1 and names the first broken seq", () => {
  const { dir } = setup();
  const file = join(dir, ".toolmark", "ledger.jsonl");
  const lines = readFileSync(file, "utf8").split("\n").filter(Boolean);
  lines[1] = lines[1].replace("fake task", "edited task");
  writeFileSync(file, lines.join("\n") + "\n");
  const r = cli(["ledger-verify", "--root", dir]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /broken at seq 2/);
});
