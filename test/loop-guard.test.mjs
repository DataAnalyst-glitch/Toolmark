import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { classify, GUARD_TOOLS, GUARD_MESSAGE } from "../src/guard.mjs";
import { compileGlob, matchesAny, testHeld } from "../src/ownertests.mjs";
import { preToolUse } from "./helpers/probe-payload.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GUARD = path.join(HERE, "..", "src", "guard.mjs");

const ROOT = path.join(os.tmpdir(), "tm-guard-root");
const HOME = path.join(os.tmpdir(), "tm-guard-home");
const CONFIG_DIR = path.join(HOME, ".toolmark", "configs");
const ctx = (extra = {}) => ({ root: ROOT, win: process.platform === "win32", ownerTests: ["test/owner/**", "fixtures/held.test.mjs"], configDir: CONFIG_DIR, ...extra });
const rel = (p) => path.join(ROOT, p);

const writeCall = (p, tool = "fs_write", key = "path") => preToolUse("fs_write", { cwd: ROOT, tool_input: { [key]: p, text: "x" } }) && { ...preToolUse("fs_write", { cwd: ROOT, tool_input: { [key]: p, text: "x" } }), tool_name: tool };
const shellCall = (command) => preToolUse("execute_pwsh", { cwd: ROOT, tool_input: { command, description: "d" } });

test("blocked file write for each Protected_Path kind", () => {
  assert.equal(classify(writeCall(rel(".toolmark/ledger.jsonl")), ctx()), "the ledger");
  assert.equal(classify(writeCall(rel(".toolmark/gaps.jsonl")), ctx()), "the ledger");
  assert.equal(classify(writeCall(path.join(CONFIG_DIR, "abc.json")), ctx()), "the verifier config");
  assert.equal(classify(writeCall(rel(".kiro/hooks/toolmark-guard.json")), ctx()), "a Toolmark hook file");
  assert.equal(classify(writeCall(rel("test/owner/a.test.mjs")), ctx()), "an owner-held test");
  assert.equal(classify(writeCall(rel("fixtures/held.test.mjs")), ctx()), "an owner-held test");
});

test("relative paths resolve against cwd; other write tools and keys are covered", () => {
  assert.equal(classify(writeCall(".toolmark/ledger.jsonl"), ctx()), "the ledger");
  assert.equal(classify(writeCall(".toolmark/ledger.jsonl", "delete_file", "targetFile"), ctx()), "the ledger");
  assert.equal(classify(writeCall(".toolmark/ledger.jsonl", "smart_relocate", "destinationPath"), ctx()), "the ledger");
  assert.equal(classify(writeCall(".toolmark/ledger.jsonl", "str_replace"), ctx()), "the ledger");
});

test("blocked shell command for each form", () => {
  const c = ctx();
  assert.equal(classify(shellCall("echo x >> .toolmark/ledger.jsonl"), c), "the ledger");
  assert.equal(classify(shellCall("Remove-Item .toolmark\\ledger.jsonl"), c), "the ledger");
  assert.equal(classify(shellCall(`Set-Content ${CONFIG_DIR}\\abc.json x`), c), "the verifier config");
  assert.equal(classify(shellCall("del .toolmark/configs/abc.json"), c), "the verifier config");
  assert.equal(classify(shellCall("echo {} > .kiro/hooks/toolmark-gate.json"), c), "a Toolmark hook file");
  assert.equal(classify(shellCall("echo x > test/owner/a.test.mjs"), c), "an owner-held test");
  assert.equal(classify(shellCall("echo x > fixtures/held.test.mjs"), c), "an owner-held test");
  assert.equal(classify(shellCall("node src/cli.mjs verify"), c), "an owner command");
  assert.equal(classify(shellCall("node src\\cli.mjs allow c1"), c), "an owner command");
  assert.equal(classify(shellCall('node "src/cli.mjs" verify'), c), "an owner command");
});

test("allowed: src, test, probe folder, ledger-verify, report, read tools, text fields", () => {
  const c = ctx();
  assert.equal(classify(writeCall(rel("src/a.mjs")), c), null);
  assert.equal(classify(writeCall(rel("test/a.test.mjs")), c), null);
  assert.equal(classify(writeCall(rel(".toolmark-probe/events.jsonl")), c), null);
  assert.equal(classify(writeCall(rel(".kiro/hooks/other.json")), c), null);
  assert.equal(classify(writeCall(rel(".kiro/hooks/sub/toolmark-x.json")), c), null);
  assert.equal(classify(shellCall("node src/cli.mjs ledger-verify"), c), null);
  assert.equal(classify(shellCall("node src/cli.mjs report"), c), null);
  assert.equal(classify(shellCall("type .toolmark-probe/events.jsonl"), c), null);
  assert.equal(classify(shellCall("npm test"), c), null);
  const readTool = { ...preToolUse("fs_write", { cwd: ROOT, tool_input: { path: rel(".toolmark/ledger.jsonl") } }), tool_name: "read_file" };
  assert.equal(classify(readTool, c), null);
  // text that only mentions a protected path never blocks (the guard reads path and command only)
  const withText = preToolUse("fs_write", { cwd: ROOT, tool_input: { path: rel("src/a.mjs"), text: "see .toolmark/ledger.jsonl and test/owner/x" } });
  assert.equal(classify(withText, c), null);
  const upd = { ...withText, tool_name: "task_update", tool_input: { tasksFilePath: rel(".kiro/specs/x/tasks.md"), taskId: "1. fix .toolmark/ledger.jsonl", status: "completed" } };
  assert.equal(classify(upd, c), null);
});

test("paths with .., mixed separators and different case", () => {
  const c = ctx({ win: true });
  assert.equal(classify(writeCall(rel("src/../.toolmark/ledger.jsonl")), c), "the ledger");
  assert.equal(classify(writeCall(ROOT + "/.TOOLMARK\\Ledger.jsonl"), c), "the ledger");
  assert.equal(classify(writeCall(ROOT + "\\.kiro/hooks\\TOOLMARK-Guard.JSON"), c), "a Toolmark hook file");
  assert.equal(classify(writeCall(ROOT + "/TEST/Owner/A.test.mjs"), c), "an owner-held test");
  assert.equal(classify(shellCall("Remove-Item .\\.TOOLMARK\\ledger.jsonl"), c), "the ledger");
});

test("no Owner_Tests: owner-held test paths are not protected", () => {
  assert.equal(classify(writeCall(rel("test/owner/a.test.mjs")), ctx({ ownerTests: [] })), null);
});

test("every tool name in the P10 note is in GUARD_TOOLS", () => {
  const note = fs.readFileSync(path.join(HERE, "..", "docs", "probes", "p10-pretooluse-exit2.md"), "utf8");
  const names = new Set();
  for (const line of note.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((s) => s.trim());
    const m = /^`([a-z_]+)`$/.exec(cells[2] ?? "");
    if (m) names.add(m[1]);
  }
  assert.ok(names.has("fs_write") && names.has("execute_pwsh"), "table parsed");
  const have = new Set([...GUARD_TOOLS.write, ...GUARD_TOOLS.shell].map((t) => t.name));
  for (const n of names) assert.ok(have.has(n), n);
  assert.deepEqual(GUARD_TOOLS.write.find((t) => t.name === "fs_write").keys, ["path"]);
  assert.deepEqual(GUARD_TOOLS.shell.find((t) => t.name === "execute_pwsh").keys, ["command"]);
});

test("GUARD_MESSAGE is addressed to the Owner", () => {
  assert.equal(
    GUARD_MESSAGE("the ledger"),
    "Toolmark guard: a write to the ledger was blocked. The Owner holds this path; make this change in a terminal.",
  );
});

function startGuard(input, cwd) {
  return spawnSync(process.execPath, [GUARD], { input, cwd, encoding: "utf8" });
}

test("real process: blocks a ledger write with exit 2, allows src, tolerates garbage", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-guard-proc-"));
  try {
    const blocked = startGuard(JSON.stringify(preToolUse("fs_write", { cwd: dir, tool_input: { path: ".toolmark/ledger.jsonl", text: "x" } })), dir);
    assert.equal(blocked.status, 2);
    assert.equal(blocked.stdout, "");
    assert.equal(blocked.stderr.trim(), GUARD_MESSAGE("the ledger"));
    const shell = startGuard(JSON.stringify(preToolUse("execute_pwsh", { cwd: dir, tool_input: { command: "node src/cli.mjs verify" } })), dir);
    assert.equal(shell.status, 2);
    assert.match(shell.stderr, /an owner command/);
    const ok = startGuard(JSON.stringify(preToolUse("fs_write", { cwd: dir, tool_input: { path: "src/a.mjs", text: "x" } })), dir);
    assert.equal(ok.status, 0);
    assert.equal(ok.stdout, "");
    for (const bad of ["", "not json", "[]", "{}", JSON.stringify({ tool_name: "fs_write" })]) {
      const r = startGuard(bad, dir);
      assert.equal(r.status, 0, JSON.stringify(bad));
      assert.equal(r.stdout, "");
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("20 real process starts have a median under 200 ms", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-guard-time-"));
  try {
    const input = JSON.stringify(preToolUse("fs_write", { cwd: dir, tool_input: { path: "src/a.mjs", text: "x" } }));
    assert.equal(startGuard(input, dir).status, 0); // warm-up start, not counted
    const times = [];
    for (let i = 0; i < 20; i++) {
      const t = process.hrtime.bigint();
      const r = startGuard(input, dir);
      times.push(Number(process.hrtime.bigint() - t) / 1e6);
      assert.equal(r.status, 0);
    }
    times.sort((a, b) => a - b);
    const median = (times[9] + times[10]) / 2;
    assert.ok(median < 200, `median ${median.toFixed(0)} ms`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---- properties ----

const seg = fc.stringMatching(/^[a-z]{1,6}$/).filter((s) => s !== "owner");
const segs = fc.array(seg, { minLength: 1, maxLength: 4 });
const RUNS = { numRuns: 100 };

test("Feature: toolmark-loop, Property 1: glob matching is closed and local", () => {
  // **Validates: Requirements 5.1, 5.3**
  fc.assert(
    fc.property(segs, segs, fc.boolean(), (d, p, win) => {
      const dir = d.join("/");
      const file = [...d, ...p].join("/");
      assert.ok(compileGlob(`${dir}/**`, win).test(file));
      if (p.length > 1) assert.ok(!compileGlob(`${dir}/*`, win).test(file), "* never crosses /");
      assert.ok(compileGlob(file, win).test(file));
      assert.ok(!compileGlob(file, win).test(file + "x"));
      assert.equal(compileGlob(file, true).test(file.toUpperCase()), true);
      assert.equal(compileGlob(file, false).test(file.toUpperCase()), false);
    }),
    RUNS,
  );
});

test("Feature: toolmark-loop, Property 2: guard never blocks unprotected paths", () => {
  // **Validates: Requirements 4.4**
  fc.assert(
    fc.property(fc.constantFrom("src", "test"), segs, fc.boolean(), (top, p, win) => {
      const file = rel([top, ...p].join("/"));
      const c = ctx({ win });
      assert.equal(classify(writeCall(file), c), null);
      assert.equal(classify(shellCall(`echo x > ${top}/${p.join("/")}`), c), null);
    }),
    RUNS,
  );
  fc.assert(
    fc.property(
      fc.stringMatching(/^[a-z_]{1,12}$/).filter((n) => ![...GUARD_TOOLS.write, ...GUARD_TOOLS.shell].some((t) => t.name === n)),
      (name) => {
        const call = { ...writeCall(rel(".toolmark/ledger.jsonl")), tool_name: name, tool_input: { path: rel(".toolmark/ledger.jsonl"), command: "node src/cli.mjs verify" } };
        assert.equal(classify(call, ctx()), null);
      },
    ),
    RUNS,
  );
});

function spell(tail, rnd) {
  // tail: array of segments below a base; vary separators, add . and x/.. segments, vary case
  const out = [];
  tail.forEach((s, i) => {
    if (rnd.dots && i > 0) out.push(".");
    if (rnd.detour && i > 0) out.push("zz", "..");
    out.push(rnd.upper[i % rnd.upper.length] ? s.toUpperCase() : s);
  });
  return out.reduce((acc, s, i) => acc + (i === 0 ? "" : rnd.seps[i % rnd.seps.length]) + s, "");
}
const spelling = fc.record({
  dots: fc.boolean(),
  detour: fc.boolean(),
  upper: fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }),
  seps: fc.array(fc.constantFrom("/", "\\"), { minLength: 1, maxLength: 4 }),
});

test("Feature: toolmark-loop, Property 3: guard blocks every spelling of a protected path", () => {
  // **Validates: Requirements 4.2, 4.7**
  const cases = [
    [ROOT, [".toolmark", "ledger.jsonl"], "the ledger"],
    [ROOT, [".kiro", "hooks", "toolmark-guard.json"], "a Toolmark hook file"],
    [ROOT, ["test", "owner", "a.test.mjs"], "an owner-held test"],
    [CONFIG_DIR, ["abc123.json"], "the verifier config"],
  ];
  fc.assert(
    fc.property(fc.constantFrom(...cases), spelling, fc.constantFrom("fs_write", "fs_append", "delete_file"), ([base, tail, kind], rnd, tool) => {
      const key = tool === "delete_file" ? "targetFile" : "path";
      const value = base + "/" + spell(tail, rnd);
      assert.equal(classify(writeCall(value, tool, key), ctx({ win: true })), kind, value);
    }),
    RUNS,
  );
});

test("Feature: toolmark-loop, Property 5: test-held label is total and monotone", () => {
  // **Validates: Requirements 5.3**
  const paths = ["test/a.test.mjs", "test/owner/b.test.mjs", "test/owner/", "test/", "x/y.mjs"];
  const globPool = ["test/owner/**", "test/a.test.mjs", "test/**", "x/*.mjs", "**"];
  fc.assert(
    fc.property(
      fc.array(fc.constantFrom(...paths, "--flag"), { maxLength: 4 }),
      fc.uniqueArray(fc.constantFrom(...globPool), { maxLength: 4 }),
      fc.constantFrom(...globPool),
      fc.boolean(),
      (args, globs, extra, win) => {
        const argv = ["node", "--test", ...args];
        const a = testHeld(argv, globs, win);
        assert.ok(a === "owner-held" || a === "agent-writable");
        if (a === "owner-held") assert.equal(testHeld(argv, [...globs, extra], win), "owner-held");
        if (!args.some((x) => !x.startsWith("-"))) assert.equal(a, "agent-writable");
        assert.equal(matchesAny("never/matches.txt", [], win), false);
      },
    ),
    RUNS,
  );
});
