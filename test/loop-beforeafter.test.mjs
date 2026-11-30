import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { baselineRun, mapBeforeAfter, REASONS } from "../src/beforeafter.mjs";
import { fingerprint, headSha } from "../src/tree.mjs";

// Under `node --test` this variable makes a nested `node --test` act as a reporting child
// and exit 0 whatever happens. The code under test runs a real nested run, so clear it.
delete process.env.NODE_TEST_CONTEXT;

function git(cwd, ...args) {
  const r = spawnSync("git", args, { cwd, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), "tm-ba-test-"));
  git(root, "init", "-q");
  git(root, "config", "user.name", "Test");
  git(root, "config", "user.email", "test@example.com");
  git(root, "config", "commit.gpgsign", "false");
  writeFileSync(join(root, ".gitignore"), "node_modules\n");
  mkdirSync(join(root, "src"));
  mkdirSync(join(root, "test"));
  writeFileSync(join(root, "src", "lib.mjs"), "export const old = 1;\n");
  mkdirSync(join(root, "node_modules"));
  writeFileSync(join(root, "node_modules", "sentinel.txt"), "keep");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  return root;
}

const worktreeLines = (root) => git(root, "worktree", "list").trim().split(/\r?\n/).filter(Boolean).length;
const TMP_ROOT = mkdtempSync(join(tmpdir(), "tm-ba-root-"));
process.on("exit", () => rmSync(TMP_ROOT, { recursive: true, force: true }));
const baTemps = () => readdirSync(TMP_ROOT).filter((n) => n.startsWith("toolmark-ba-"));

function newFeature(root) {
  writeFileSync(join(root, "src", "lib.mjs"), "export const old = 1;\nexport function added() { return 2; }\n");
  writeFileSync(
    join(root, "test", "new.test.mjs"),
    'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { added } from "../src/lib.mjs";\ntest("added", () => assert.equal(added(), 2));\n',
  );
  return [{ status: "untracked", path: "test/new.test.mjs" }];
}

const argvFor = (f) => [process.execPath, "--test", f];

test("fail_to_pass: new function and new test", async () => {
  const root = makeRepo();
  try {
    const testsChanged = newFeature(root);
    const r = await baselineRun({ root, sha: headSha(root), argv: argvFor("test/new.test.mjs"), passExitCode: 0, timeoutMs: 60000, testsChanged });
    assert.deepEqual(r, { beforeAfter: "fail_to_pass" });
    assert.equal(worktreeLines(root), 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("pass_to_pass: always-passing test", async () => {
  const root = makeRepo();
  try {
    writeFileSync(
      join(root, "test", "ok.test.mjs"),
      'import { test } from "node:test";\ntest("ok", () => {});\n',
    );
    const r = await baselineRun({
      root,
      sha: headSha(root),
      argv: argvFor("test/ok.test.mjs"),
      passExitCode: 0,
      timeoutMs: 60000,
      testsChanged: [{ status: "untracked", path: "test/ok.test.mjs" }],
    });
    assert.deepEqual(r, { beforeAfter: "pass_to_pass" });
    assert.equal(existsSync(join(root, "node_modules", "sentinel.txt")), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("forced failure after link: not_run and everything cleaned up", async () => {
  const root = makeRepo();
  try {
    const testsChanged = newFeature(root);
    const before = fingerprint(root);
    const tempsBefore = baTemps();
    const r = await baselineRun({
      root,
      sha: headSha(root),
      argv: argvFor("test/new.test.mjs"),
      passExitCode: 0,
      timeoutMs: 60000,
      testsChanged,
      tmpRoot: TMP_ROOT,
      inject: { after: "link" },
    });
    assert.equal(r.beforeAfter, "not_run");
    assert.ok(Object.values(REASONS).includes(r.beforeAfterReason));
    assert.equal(worktreeLines(root), 1);
    assert.deepEqual(baTemps(), tempsBefore);
    assert.equal(fingerprint(root), before);
    assert.equal(existsSync(join(root, "node_modules", "sentinel.txt")), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("timeout gives reason timeout", async () => {
  const root = makeRepo();
  try {
    writeFileSync(
      join(root, "test", "slow.test.mjs"),
      'import { test } from "node:test";\ntest("slow", async () => { await new Promise((r) => setTimeout(r, 20000)); });\n',
    );
    const r = await baselineRun({
      root,
      sha: headSha(root),
      argv: argvFor("test/slow.test.mjs"),
      passExitCode: 0,
      timeoutMs: 800,
      testsChanged: [{ status: "untracked", path: "test/slow.test.mjs" }],
    });
    assert.deepEqual(r, { beforeAfter: "not_run", beforeAfterReason: "timeout" });
    assert.equal(worktreeLines(root), 1);
    assert.equal(existsSync(join(root, "node_modules", "sentinel.txt")), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("real node_modules unchanged after a passing and a failed run", async () => {
  const root = makeRepo();
  try {
    const count = () => readdirSync(join(root, "node_modules")).sort().join(",");
    const before = count();
    const testsChanged = newFeature(root);
    await baselineRun({ root, sha: headSha(root), argv: argvFor("test/new.test.mjs"), passExitCode: 0, timeoutMs: 60000, testsChanged });
    assert.equal(count(), before);
    await baselineRun({ root, sha: "0".repeat(40), argv: argvFor("test/new.test.mjs"), passExitCode: 0, timeoutMs: 60000, testsChanged });
    assert.equal(count(), before);
    assert.equal(existsSync(join(root, "node_modules", "sentinel.txt")), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("baselineRun never throws on bad input", async () => {
  const r = await baselineRun({});
  assert.equal(r.beforeAfter, "not_run");
});

// Feature: toolmark-loop, Property 6: Baseline mapping is a truth table
// **Validates: Requirements 3.4**
test("Property 6: mapBeforeAfter is a truth table", () => {
  const state = fc.constantFrom("passed", "failed", "could_not_run", "absent", "not_run", undefined, null, "x");
  fc.assert(
    fc.property(state, state, (cur, base) => {
      const out = mapBeforeAfter(cur, base);
      if (cur === "passed" && base === "failed") return out === "fail_to_pass";
      if (cur === "passed" && base === "passed") return out === "pass_to_pass";
      return out === null;
    }),
    { numRuns: 200 },
  );
});
