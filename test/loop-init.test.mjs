import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { appendEntry } from "../src/append.mjs";
import { runVerify } from "../src/cli.mjs";
import { loadConfig } from "../src/config.mjs";
import { buildConfig, proposeDefaultTest, proposeFromTasks, runInit } from "../src/init.mjs";
import { safePath } from "../src/run.mjs";
import { runReport } from "../src/report/command.mjs";
import { fingerprint, headSha } from "../src/tree.mjs";

const git = (dir, ...args) => {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
};

function project(tasksText, pkg) {
  const dir = mkdtempSync(join(tmpdir(), "tm-init-repo-"));
  const cfgDir = mkdtempSync(join(tmpdir(), "tm-init-cfg-"));
  mkdirSync(join(dir, ".kiro", "specs", "s"), { recursive: true });
  writeFileSync(join(dir, ".kiro", "specs", "s", "tasks.md"), tasksText);
  if (pkg !== undefined) writeFileSync(join(dir, "package.json"), pkg);
  return { dir, configPath: join(cfgDir, "config.json") };
}

const run = (p, extra = {}) => {
  const lines = [];
  return runInit({
    root: p.dir,
    configPath: p.configPath,
    stdin: Readable.from(["YES\n"]),
    isTTY: true,
    write: (s) => lines.push(s),
    ...extra,
  }).then((code) => ({ code, lines }));
};

const FIVE = [1, 2, 3, 4, 5].map((i) => `- [ ] ${i}. Task ${i}\n  - Writes \`src/file${i}.mjs\`\n`).join("");

test("five tasks with one path each give five T-file proposals", () => {
  const r = proposeFromTasks(FIVE);
  assert.equal(r.files.length, 5);
  assert.equal(r.tests.length, 0);
  assert.deepEqual(r.files.map((f) => f.path), [1, 2, 3, 4, 5].map((i) => `src/file${i}.mjs`));
});

test("other paths of a task are skipped with the reason", () => {
  const r = proposeFromTasks("- [ ] 1. T\n  - `src/a.mjs` and `src/b.mjs`\n");
  assert.equal(r.files.length, 1);
  assert.deepEqual(r.skipped, [{ taskId: "1", path: "src/b.mjs", reason: "one verifier per task" }]);
});

test("a T-test needs the exact form and a safe path", () => {
  const r = proposeFromTasks(
    "- [ ] 1. A\n  - Check: `node --test test/a.test.mjs`\n- [ ] 2. B\n  - `node --test ../x.mjs`\n- [ ] 3. C\n  - `node --test --watch a.mjs`\n",
  );
  assert.deepEqual(r.tests, [{ taskId: "1", argv: ["node", "--test", "test/a.test.mjs"] }]);
  assert.equal(r.files.length, 0);
});

test("no paths give zero proposals, a reason and no file", async () => {
  const p = project("- [ ] 1. Think\n- [ ] 2. Talk\n", "{}");
  const { code, lines } = await run(p);
  assert.equal(code, 0);
  assert.ok(lines.some((l) => /^0 proposals: /.test(l)));
  assert.equal(existsSync(p.configPath), false);
});

test("an existing config stays byte-identical and nothing is asked", async () => {
  const p = project(FIVE);
  writeFileSync(p.configPath, "keep me\n");
  const before = readFileSync(p.configPath);
  const { code, lines } = await run(p);
  assert.equal(code, 1);
  assert.ok(lines.some((l) => l.startsWith("config exists; left unchanged")));
  assert.deepEqual(readFileSync(p.configPath), before);
});

test("no Approval writes nothing", async () => {
  const p = project(FIVE);
  const { code } = await run(p, { stdin: Readable.from(["no\n"]) });
  assert.equal(code, 1);
  assert.equal(existsSync(p.configPath), false);
});

test("piped YES (not a terminal) writes nothing", async () => {
  const p = project(FIVE);
  const { code } = await run(p, { isTTY: false });
  assert.equal(code, 1);
  assert.equal(existsSync(p.configPath), false);
});

test("a target inside the repository is refused", async () => {
  const p = project(FIVE);
  const inside = join(p.dir, "cfg.json");
  const { code } = await run(p, { configPath: inside });
  assert.equal(code, 1);
  assert.equal(existsSync(inside), false);
});

test("several specs without --spec: list, write nothing, exit 1", async () => {
  const p = project(FIVE);
  mkdirSync(join(p.dir, ".kiro", "specs", "t"), { recursive: true });
  writeFileSync(join(p.dir, ".kiro", "specs", "t", "tasks.md"), FIVE);
  const { code, lines } = await run(p);
  assert.equal(code, 1);
  assert.ok(lines.some((l) => l.trim() === "s") && lines.some((l) => l.trim() === "t"));
  assert.equal(existsSync(p.configPath), false);
  const ok = await run(p, { spec: "t" });
  assert.equal(ok.code, 0);
});

test("a Check: command that would create a marker file creates none", async () => {
  const p = project("- [ ] 1. Mark\n  - Check: `node -e \"require('fs').writeFileSync('marker.txt','x')\"`\n");
  const { code } = await run(p);
  assert.equal(code, 0);
  assert.equal(existsSync(join(p.dir, "marker.txt")), false);
  assert.equal(existsSync(p.configPath), false);
});

test("package.json scripts.test becomes defaultTest with empty coveredTasks", async () => {
  assert.deepEqual(proposeDefaultTest('{"scripts":{"test":"node --test"}}'), { argv: ["node", "--test"] });
  assert.equal(proposeDefaultTest('{"scripts":{"test":"npm run x"}}').argv, null);
  const p = project(FIVE, '{"scripts":{"test":"node --test test/x.test.mjs"}}');
  const { code, lines } = await run(p);
  assert.equal(code, 0);
  assert.ok(lines.some((l) => l.includes("from package.json (agent-writable)")));
  const c = JSON.parse(readFileSync(p.configPath, "utf8"));
  assert.deepEqual(c.defaultTest, { argv: ["node", "--test", "test/x.test.mjs"], passExitCode: 0, coveredTasks: [] });
});

test("the written file loads and uses exclusive create", async () => {
  const p = project(FIVE);
  const { code, lines } = await run(p);
  assert.equal(code, 0);
  assert.ok(lines.some((l) => l.includes("from tasks.md (agent-writable)")));
  const loaded = loadConfig(p.configPath, { root: p.dir });
  assert.equal(loaded.ok, true, JSON.stringify(loaded.errors));
  assert.equal(Object.keys(loaded.config.tasks).length, 5);
  assert.equal(loaded.config.timeoutSeconds, 120);
  assert.deepEqual(buildConfig({ tests: [{ taskId: "1", argv: ["node", "--test", "a"] }, { taskId: "1", argv: ["node", "--test", "b"] }] }).tasks["1"].argv, ["node", "--test", "a"]);
});

test("this repository's toolmark-report tasks.md gives one T-test per task with an exact-form Check", () => {
  const text = readFileSync(resolve(".kiro/specs/toolmark-report/tasks.md"), "utf8");
  const lines = text.split(/\r?\n/);
  const starts = [];
  lines.forEach((l, i) => {
    if (/^\s*- \[( |x|~|-)\]\*?\s+\d+(\.\d+)*[.\s]/.test(l)) starts.push(i);
  });
  let expected = 0;
  starts.forEach((s, k) => {
    const block = lines.slice(s, k + 1 < starts.length ? starts[k + 1] : lines.length).join("\n");
    if (/`node --test test\/[\w.-]+\.test\.mjs`/.test(block)) expected++;
  });
  assert.ok(expected > 10);
  const r = proposeFromTasks(text, resolve("."));
  assert.equal(r.tests.length, expected);
});

test("after init and verify with Approval, the report states a coverage above zero", async () => {
  const tasks = "- [ ] 1. Add check\n  - Check: `node --test test/a.test.mjs`\n";
  const p = project(tasks, '{"name":"fx"}');
  mkdirSync(join(p.dir, "test"), { recursive: true });
  writeFileSync(join(p.dir, "test", "a.test.mjs"), 'import test from "node:test";\ntest("ok", () => {});\n');
  git(p.dir, "init", "-q");
  git(p.dir, "config", "user.email", "t@example.invalid");
  git(p.dir, "config", "user.name", "tester");
  git(p.dir, "add", "-A");
  git(p.dir, "commit", "-q", "-m", "init");
  const init = await run(p);
  assert.equal(init.code, 0);
  const hook = appendEntry(p.dir, "hook_event", { event_name: "PostToolUse" });
  appendEntry(p.dir, "claim", {
    claimId: `c-${hook.seq}-1`,
    specPath: ".kiro/specs/s/tasks.md",
    taskId: "1",
    taskText: "Add check",
    time: new Date().toISOString(),
    baselineSha: headSha(p.dir),
    surface: "CLI",
    surfaceBasis: "inferred",
    tickSource: "task_update_hook",
    sources: ["task_update_hook"],
    seqAtTick: hook.seq,
  });
  appendEntry(p.dir, "tree_snapshot", { fingerprint: fingerprint(p.dir) });
  const code = await runVerify({
    root: p.dir,
    configPath: p.configPath,
    stdin: Readable.from(["YES\n"]),
    isTTY: true,
    write() {},
    baselineRun: async () => ({ beforeAfter: "not_run", beforeAfterReason: "test" }),
  });
  assert.equal(code, 0);
  assert.equal(runReport({ root: p.dir, log() {}, err() {} }), 0);
  const md = readFileSync(join(p.dir, ".toolmark", "report.md"), "utf8");
  assert.match(md, /Verification coverage [1-9]\d* of \d+ tasks/);
  assert.ok(readdirSync(join(p.dir, ".toolmark")).includes("report.html"));
});

// Feature: toolmark-loop, Property 8
test("Property 8: at most one proposal per task, only exact forms", () => {
  const word = fc.constantFrom("a", "b.mjs", "src/x.mjs", "../y.mjs", "/abs.mjs", "C:\\z.mjs", "-v", "*.js", "node", "--test", "test/t.test.mjs", "a b");
  const span = fc.oneof(
    word.map((w) => `\`${w}\``),
    word.map((w) => `\`node --test ${w}\``),
    word.map((w) => `\`node -e ${w}\``),
    word,
  );
  const line = fc.array(span, { maxLength: 4 }).map((a) => `  - ${a.join(" ")}`);
  const task = fc.tuple(fc.integer({ min: 1, max: 3 }), fc.array(line, { maxLength: 3 })).map(([n, ls], i) => `- [ ] ${i + 1}. Task\n${ls.join("\n")}`);
  fc.assert(
    fc.property(fc.array(task, { maxLength: 6 }), (tasksArr) => {
      const text = tasksArr.map((t, i) => t.replace(/^- \[ \] \d+\./, `- [ ] ${i + 1}.`)).join("\n");
      const root = resolve(".");
      const r = proposeFromTasks(text, root);
      const ids = [...r.tests.map((t) => t.taskId), ...r.files.map((f) => f.taskId)];
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.length <= tasksArr.length);
      for (const t of r.tests) {
        assert.equal(t.argv.length, 3);
        assert.deepEqual(t.argv.slice(0, 2), ["node", "--test"]);
        assert.notEqual(safePath(root, t.argv[2]), null);
        assert.ok(!t.argv[2].startsWith("-"));
      }
      for (const f of r.files) assert.notEqual(safePath(root, f.path), null);
    }),
    { numRuns: 200 },
  );
});
