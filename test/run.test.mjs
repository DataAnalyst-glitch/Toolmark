import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { classifyExit, safePath, runTest, checkFile } from "../src/run.mjs";

function git(cwd, ...args) {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], {
    cwd,
    shell: false,
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), "toolmark-run-"));
  git(dir, "init", "-q");
  writeFileSync(join(dir, "base.txt"), "base\n");
  git(dir, "add", "base.txt");
  git(dir, "commit", "-q", "-m", "init");
  return { dir, sha: git(dir, "rev-parse", "HEAD") };
}

test("runTest: exit 0 equals pass code gives passed", async () => {
  const r = await runTest({ argv: ["node", "-e", "process.exit(0)"], passExitCode: 0 }, { cwd: tmpdir() });
  assert.equal(r.result, "passed");
  assert.equal(r.exitCode, 0);
  assert.deepEqual(r.argv, ["node", "-e", "process.exit(0)"]);
  assert.ok(typeof r.durationMs === "number");
  assert.match(r.startedAt, /^\d{4}-\d\d-\d\dT.*Z$/);
});

test("runTest: non-matching exit code gives failed", async () => {
  const r = await runTest({ argv: ["node", "-e", "console.log('boom');process.exit(3)"], passExitCode: 0 }, { cwd: tmpdir() });
  assert.equal(r.result, "failed");
  assert.equal(r.exitCode, 3);
  assert.match(r.output, /boom/);
});

test("runTest: one-second timeout gives could_not_run, not failed", async () => {
  const r = await runTest(
    { argv: ["node", "-e", "setTimeout(()=>{},30000)"], passExitCode: 0 },
    { cwd: tmpdir(), timeoutMs: 1000 },
  );
  assert.equal(r.result, "could_not_run");
  assert.ok(r.durationMs < 20000);
});

test("runTest: start failure gives could_not_run", async () => {
  const r = await runTest({ argv: ["toolmark-no-such-binary-xyz"], passExitCode: 0 }, { cwd: tmpdir() });
  assert.equal(r.result, "could_not_run");
});

test("runTest: output is redacted", async () => {
  const code = "console.log('API_KEY=fakevalue12345')";
  const r = await runTest({ argv: ["node", "-e", code], passExitCode: 0 }, { cwd: tmpdir() });
  assert.equal(r.result, "passed");
  assert.ok(!r.output.includes("fakevalue12345"));
  assert.match(r.output, /\[REDACTED\]/);
});

test("checkFile: untracked present file gives passed", () => {
  const { dir, sha } = makeRepo();
  try {
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src", "newfile.txt"), "x\n");
    const r = checkFile(dir, sha, "src/newfile.txt");
    assert.equal(r.result, "passed");
    assert.match(r.startedAt, /Z$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkFile: create X with X absent gives absent", () => {
  const { dir, sha } = makeRepo();
  try {
    assert.equal(checkFile(dir, sha, "src/missing.txt").result, "absent");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkFile: path outside root is rejected as could_not_run", () => {
  const { dir, sha } = makeRepo();
  try {
    assert.equal(checkFile(dir, sha, "../outside.txt").result, "could_not_run");
    assert.equal(checkFile(dir, sha, resolve(dir, "base.txt")).result, "could_not_run");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkFile: bad SHA gives could_not_run", () => {
  const { dir } = makeRepo();
  try {
    assert.equal(checkFile(dir, "0".repeat(40), "base.txt").result, "could_not_run");
    assert.equal(checkFile(dir, null, "base.txt").result, "could_not_run");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Feature: toolmark-core, Property 9: Exit code classification
// Validates: Requirements 5.9, 6.1, 6.2
test("Property 9: classifyExit passed iff equal", () => {
  fc.assert(
    fc.property(fc.integer({ min: -300, max: 300 }), fc.integer({ min: -300, max: 300 }), (code, pass) => {
      assert.equal(classifyExit(code, pass), code === pass ? "passed" : "failed");
    }),
    { numRuns: 200 },
  );
  fc.assert(
    fc.property(fc.integer({ min: -5, max: 5 }), (n) => {
      assert.equal(classifyExit(n, n), "passed");
      assert.equal(classifyExit(n + 1, n), "failed");
    }),
    { numRuns: 100 },
  );
});

// Feature: toolmark-core, Property 10: Path containment
// Validates: Requirements 7.5
test("Property 10: safePath returns a path inside root or null", () => {
  const root = resolve(tmpdir(), "toolmark-root");
  const prefix = root + sep;
  const seg = fc.oneof(fc.constantFrom("a", "b", "src", "..", ".", ""), fc.string({ maxLength: 6 }));
  const sepc = fc.constantFrom("/", "\\");
  const pathArb = fc
    .array(fc.tuple(seg, sepc), { maxLength: 6 })
    .map((parts) => parts.map(([s, c]) => s + c).join("") + "x");

  // any input: null or strictly inside root
  fc.assert(
    fc.property(fc.oneof(pathArb, fc.string(), fc.anything()), (p) => {
      const r = safePath(root, p);
      assert.ok(r === null || (typeof r === "string" && r.startsWith(prefix)));
    }),
    { numRuns: 300 },
  );

  // escaping paths always give null
  const escaping = fc.oneof(
    fc.array(fc.constantFrom("a", "b"), { maxLength: 3 }).chain((pre) =>
      fc.constant([...pre, ...Array(pre.length + 1).fill("..")].join("/") + "/x"),
    ),
    fc.constant("../x"),
    fc.constant("..\\x"),
    fc.constantFrom("a", "b").map((s) => `/${s}`),
    fc.constantFrom("a", "b").map((s) => `\\${s}`),
    fc.constantFrom("C", "D", "z").map((d) => `${d}:\\x`),
    fc.constantFrom("C", "D").map((d) => `${d}:x`),
    fc.constant(resolve(tmpdir(), "other", "f.txt")),
  );
  fc.assert(
    fc.property(escaping, (p) => {
      assert.equal(safePath(root, p), null);
    }),
    { numRuns: 200 },
  );

  // examples and invalid types
  assert.equal(safePath(root, "src/a.txt"), resolve(root, "src", "a.txt"));
  for (const bad of [undefined, null, 5, "", {}, []]) assert.equal(safePath(root, bad), null);
});

test("runTest: timeout settles on time when a grandchild holds stdio", async () => {
  const code = "require('node:child_process').spawn(process.execPath,['-e','setTimeout(()=>{},8000)'],{stdio:'inherit'});setTimeout(()=>{},8000)";
  const t0 = Date.now();
  const r = await runTest({ argv: [process.execPath, "-e", code], passExitCode: 0 }, { cwd: tmpdir(), timeoutMs: 1000 });
  assert.equal(r.result, "could_not_run");
  assert.ok(Date.now() - t0 < 3000, `took ${Date.now() - t0} ms`);
});
test("checkFile: a/../b.txt is normalized to b.txt", () => {
  const { dir, sha } = makeRepo();
  try {
    writeFileSync(join(dir, "b.txt"), "x\n");
    assert.equal(checkFile(dir, sha, "a/../b.txt").result, "passed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("runTest: missing command output contains the hint", async () => {
  const r = await runTest({ argv: ["toolmark-no-such-binary-xyz"], passExitCode: 0 }, { cwd: tmpdir() });
  assert.equal(r.result, "could_not_run");
  assert.ok(r.output.includes("command not found or not runnable without a shell"));
  assert.ok(r.output.includes("use node directly"));
});

test("runTest: failing node --test verifier gives failed even with NODE_TEST_CONTEXT set in the parent", async () => {
  const dir = mkdtempSync(join(tmpdir(), "toolmark-ctx-"));
  const prev = process.env.NODE_TEST_CONTEXT;
  process.env.NODE_TEST_CONTEXT = "child-v8";
  try {
    writeFileSync(join(dir, "bad.test.mjs"), 'import { test } from "node:test";\ntest("bad", () => { throw new Error("x"); });\n');
    const r = await runTest({ argv: [process.execPath, "--test", "bad.test.mjs"], passExitCode: 0 }, { cwd: dir, timeoutMs: 60000 });
    assert.equal(r.result, "failed");
  } finally {
    if (prev === undefined) delete process.env.NODE_TEST_CONTEXT;
    else process.env.NODE_TEST_CONTEXT = prev;
    rmSync(dir, { recursive: true, force: true });
  }
});
