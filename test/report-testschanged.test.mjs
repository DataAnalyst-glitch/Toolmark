import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { appendEntry, readLines } from "../src/append.mjs";
import { collectTestsChanged, runVerify } from "../src/cli.mjs";
import { parseEntry } from "../src/ledger.mjs";
import { headSha } from "../src/tree.mjs";

function git(dir, ...args) {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

function setup(baselineSha, prep) {
  const dir = mkdtempSync(join(tmpdir(), "tm-tc-repo-"));
  const out = mkdtempSync(join(tmpdir(), "tm-tc-cfg-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.invalid");
  git(dir, "config", "user.name", "tester");
  writeFileSync(join(dir, "readme.txt"), "fake\n");
  git(dir, "add", "readme.txt");
  git(dir, "commit", "-q", "-m", "init");
  if (prep) prep(dir);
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
      tasks: { 1: { type: "T-test", argv, passExitCode: 0 } },
    }),
  );
  const base = baselineSha === undefined ? headSha(dir) : baselineSha;
  const hook = appendEntry(dir, "hook_event", { event_name: "PostToolUse" });
  appendEntry(dir, "claim", {
    claimId: `c-${hook.seq}-1`,
    specPath: ".kiro/specs/s/tasks.md",
    taskId: "1",
    taskText: "fake task",
    time: new Date().toISOString(),
    baselineSha: base,
    surface: "CLI",
    surfaceBasis: "inferred",
    tickSource: "task_update_hook",
    sources: ["task_update_hook"],
    seqAtTick: hook.seq,
  });
  return { dir, configPath, base };
}

function addTestFiles(dir) {
  mkdirSync(join(dir, "test"), { recursive: true });
  writeFileSync(join(dir, "test", "a.test.mjs"), "// tracked\n");
  git(dir, "add", "test/a.test.mjs");
  writeFileSync(join(dir, "test", "b.test.mjs"), "// untracked\n");
}

const verify = (dir, configPath) =>
  runVerify({ root: dir, configPath, stdin: Readable.from(["YES\n"]), isTTY: true, write() {} });
const entriesOf = (dir) => readLines(dir).map(parseEntry);

test("list shape: tracked and untracked test files, same as the preview filter", () => {
  const { dir, base } = setup();
  addTestFiles(dir);
  writeFileSync(join(dir, "notes.txt"), "not a test\n");
  const r = collectTestsChanged(dir, base);
  assert.deepEqual(Object.keys(r), ["testsChanged"]);
  assert.deepEqual(r.testsChanged, [
    { status: "A", path: "test/a.test.mjs" },
    { status: "untracked", path: "test/b.test.mjs" },
  ]);
});

test("empty list when no test or config file changed", () => {
  const { dir, base } = setup();
  assert.deepEqual(collectTestsChanged(dir, base), { testsChanged: [] });
});

test("unknown baseline gives null plus reason", () => {
  const { dir } = setup();
  for (const bad of ["0".repeat(40), undefined, "--bad"]) {
    const r = collectTestsChanged(dir, bad);
    assert.equal(r.testsChanged, null);
    assert.equal(r.testsChangedReason, "git could not report changed files for this baseline");
  }
});

test("one git call per baseline: second lookup uses the cache", () => {
  const { dir, base } = setup();
  const cache = new Map();
  collectTestsChanged(dir, base, cache);
  addTestFiles(dir);
  assert.deepEqual(collectTestsChanged(dir, base, cache), { testsChanged: [] });
});

test("runVerify stores the list in the finding; real appendEntry accepts it", async () => {
  const { dir, configPath } = setup();
  addTestFiles(dir);
  assert.equal(await verify(dir, configPath), 0);
  const f = entriesOf(dir).find((e) => e.type === "finding");
  assert.deepEqual(f.payload.testsChanged, [
    { status: "A", path: "test/a.test.mjs" },
    { status: "untracked", path: "test/b.test.mjs" },
  ]);
  assert.equal(Object.hasOwn(f.payload, "testsChangedReason"), false);
});

test("runVerify stores null plus reason for an unknown baseline", async () => {
  const { dir, configPath } = setup("0".repeat(40));
  assert.equal(await verify(dir, configPath), 0);
  const f = entriesOf(dir).find((e) => e.type === "finding");
  assert.equal(f.payload.testsChanged, null);
  assert.equal(f.payload.testsChangedReason, "git could not report changed files for this baseline");
});

test("verdict is the same with a list, with an empty list and with null", async () => {
  const verdicts = [];
  for (const mode of ["list", "empty", "null"]) {
    const { dir, configPath } = setup(mode === "null" ? "0".repeat(40) : undefined);
    if (mode === "list") addTestFiles(dir);
    assert.equal(await verify(dir, configPath), 0);
    const e = entriesOf(dir);
    const v = e.find((x) => x.type === "verdict").payload;
    verdicts.push([v.verdict, v.reasonCode ?? null]);
    for (const x of e.filter((y) => y.type === "finding")) {
      assert.ok(Object.values(x.payload).every((val) => val !== undefined));
    }
  }
  assert.deepEqual(verdicts[1], verdicts[0]);
  assert.deepEqual(verdicts[2][0], verdicts[0][0]);
});

function commitTests(dir) {
  mkdirSync(join(dir, "test"), { recursive: true });
  writeFileSync(join(dir, "test", "del.test.mjs"), "// to delete\n");
  writeFileSync(join(dir, "test", "mod.test.mjs"), "// to modify\n");
  git(dir, "add", "test");
  git(dir, "commit", "-q", "-m", "tests");
}

test("status per file: deleted gives D, modified gives M, untracked gives untracked", () => {
  const { dir, base } = setup(undefined, commitTests);
  unlinkSync(join(dir, "test", "del.test.mjs"));
  writeFileSync(join(dir, "test", "mod.test.mjs"), "// changed\n");
  writeFileSync(join(dir, "test", "new.test.mjs"), "// new\n");
  const { testsChanged } = collectTestsChanged(dir, base);
  assert.deepEqual(testsChanged, [
    { status: "D", path: "test/del.test.mjs" },
    { status: "M", path: "test/mod.test.mjs" },
    { status: "untracked", path: "test/new.test.mjs" },
  ]);
});

test("stored list equals what the preview printed for the same run", async () => {
  const { dir, configPath } = setup(undefined, commitTests);
  unlinkSync(join(dir, "test", "del.test.mjs"));
  writeFileSync(join(dir, "test", "mod.test.mjs"), "// changed\n");
  writeFileSync(join(dir, "test", "new.test.mjs"), "// new\n");
  const lines = [];
  const code = await runVerify({
    root: dir,
    configPath,
    stdin: Readable.from(["YES\n"]),
    isTTY: true,
    write: (s) => lines.push(String(s)),
  });
  assert.equal(code, 0);
  const start = lines.findIndex((l) => l.includes("test and config files changed since"));
  assert.ok(start >= 0);
  const printed = [];
  for (const l of lines.slice(start + 1)) {
    const m = /^ {4}(\S+) (\S.*)$/.exec(l);
    if (!m) break;
    printed.push({ status: m[1], path: m[2] });
  }
  assert.equal(printed.length, 3);
  const f = entriesOf(dir).find((e) => e.type === "finding");
  assert.deepEqual(f.payload.testsChanged, printed);
});