import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { handleEvent } from "../src/collector.mjs";
import { parseEntry, verifyChain } from "../src/ledger.mjs";
import { readLines } from "../src/append.mjs";

const COLLECTOR = resolve("src/collector.mjs");
const FIXTURE = resolve("docs/probes/cell6-ide-spec-tasks.events.jsonl");

function git(dir, ...args) {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
}

function makeRepo(tasksText) {
  const dir = mkdtempSync(join(tmpdir(), "tm-collector-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.invalid");
  git(dir, "config", "user.name", "tester");
  mkdirSync(join(dir, ".kiro", "specs", "probe-spec"), { recursive: true });
  if (tasksText !== null) writeFileSync(join(dir, ".kiro", "specs", "probe-spec", "tasks.md"), tasksText);
  writeFileSync(join(dir, "readme.txt"), "fake\n");
  git(dir, "add", "readme.txt");
  git(dir, "commit", "-q", "-m", "init");
  return dir;
}

const entriesOf = (dir) => readLines(dir).map(parseEntry);
const tasksPath = (dir) => join(dir, ".kiro", "specs", "probe-spec", "tasks.md");

/** First session of the cell 6 probe, with the original workspace path rewritten to dir. */
function fixtureEvents(dir) {
  const orig = "c:\\Users\\ADMIN\\Documents\\toolmark";
  const rows = readFileSync(FIXTURE, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const first = rows[0].data.session_id;
  return rows
    .filter((r) => r.data.session_id === first)
    .map((r) => {
      const esc = (s) => JSON.stringify(s).slice(1, -1);
      const re = new RegExp(esc(orig).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '((?:\\\\\\\\[^"\\\\]+)*)', "g");
      const json = JSON.stringify(r.data).replace(re, (_m, rest) =>
        esc(dir) + rest.split("\\\\").join(esc(sep)));
      return JSON.parse(json);
    });
}

test("cell 6 events: one Claim from two sources, Stop snapshot, intact chain", () => {
  const dir = makeRepo("# T\n\n- [ ] 1. Create probe file A\n- [ ] 2. Create probe file B\n");
  try {
    const env = { KIRO_SESSION_ID: "x" };
    const evs = fixtureEvents(dir);
    const updates = evs.filter((e) => e.hook_event_name === "PostToolUse" && e.tool_name === "task_update");
    assert.equal(updates.length, 2);
    const run = (e) => assert.equal(handleEvent(JSON.stringify(e), dir, { env }).exitCode, 0);

    run(updates[0]); // in_progress: baseline snapshot, no Claim
    assert.equal(entriesOf(dir).filter((e) => e.type === "claim").length, 0);

    writeFileSync(tasksPath(dir), "# T\n\n- [x] 1. Create probe file A\n- [ ] 2. Create probe file B\n");
    run(evs.find((e) => e.hook_event_name === "PostTaskExec"));
    run(updates[1]);
    run(evs.find((e) => e.hook_event_name === "Stop"));
    run({ hook_event_name: "PreToolUse", tool_name: "fs_write" }); // ignored

    const entries = entriesOf(dir);
    const claims = entries.filter((e) => e.type === "claim");
    assert.equal(claims.length, 1);
    const c = claims[0].payload;
    assert.equal(c.taskId, "1");
    assert.equal(c.tickSource, "post_task_exec_hook");
    assert.equal(c.surface, "IDE");
    assert.equal(c.specPath, ".kiro/specs/probe-spec/tasks.md");
    assert.match(c.baselineSha, /^[0-9a-f]{40,64}$/);
    const extra = entries.filter((e) => e.type === "claim_source");
    assert.equal(extra.length, 1);
    assert.deepEqual([extra[0].payload.claimId, extra[0].payload.source], [c.claimId, "task_update_hook"]);
    const hook = entries.find((e) => e.type === "hook_event" && e.payload.event_name === "PostTaskExec");
    assert.equal(hook.payload.task_success, true); // hint only
    assert.equal(c.seqAtTick, hook.seq);
    const snap = entries.filter((e) => e.type === "tree_snapshot");
    assert.equal(snap.length, 1);
    assert.match(snap[0].payload.fingerprint, /^[0-9a-f]{64}$/);
    assert.ok(snap[0].seq > c.seqAtTick);
    assert.equal(verifyChain(readLines(dir)).intact, true);
    assert.ok(!existsSync(join(dir, ".toolmark", "gaps.jsonl")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("UserPromptSubmit stores the prompt", () => {
  const dir = makeRepo(null);
  try {
    const r = handleEvent(JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "approve schema" }), dir);
    assert.equal(r.exitCode, 0);
    const e = entriesOf(dir);
    assert.equal(e.length, 1);
    assert.equal(e[0].payload.prompt, "approve schema");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("unparseable payload gives capture_error and exit 0", () => {
  const dir = makeRepo(null);
  try {
    for (const raw of ["not json {", "", "[1]"]) assert.equal(handleEvent(raw, dir).exitCode, 0);
    const e = entriesOf(dir);
    assert.equal(e.length, 3);
    assert.ok(e.every((x) => x.type === "capture_error"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("missing tasks.md and file without task lines give zero Claims and capture_error", () => {
  const dir = makeRepo(null);
  try {
    const ev = { hook_event_name: "PostTaskExec", spec_name: "probe-spec", task_name: "1. x", task_success: true };
    assert.equal(handleEvent(JSON.stringify(ev), dir).exitCode, 0);
    writeFileSync(tasksPath(dir), "# nothing here\n");
    assert.equal(handleEvent(JSON.stringify(ev), dir).exitCode, 0);
    const e = entriesOf(dir);
    assert.equal(e.filter((x) => x.type === "claim").length, 0);
    assert.equal(e.filter((x) => x.type === "capture_error").length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("scan fallback finds tasks.md when spec_name is absent", () => {
  const dir = makeRepo("- [ ] 1. A\n");
  try {
    const upd = (status) => ({
      hook_event_name: "PostToolUse",
      tool_name: "task_update",
      tool_input: { taskId: "1. A", status },
    });
    handleEvent(JSON.stringify(upd("in_progress")), dir);
    writeFileSync(tasksPath(dir), "- [x] 1. A\n");
    handleEvent(JSON.stringify(upd("completed")), dir);
    const claims = entriesOf(dir).filter((x) => x.type === "claim");
    assert.equal(claims.length, 1);
    assert.equal(claims[0].payload.tickSource, "task_update_hook");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function runCollector(dir, input) {
  return new Promise((res) => {
    const p = spawn(process.execPath, [COLLECTOR], { cwd: dir, shell: false, stdio: ["pipe", "pipe", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => res({ code, err }));
    p.stdin.end(input);
  });
}

test("eight parallel collector processes give an intact chain with seq 1 to 8", async () => {
  const dir = makeRepo(null);
  try {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        runCollector(dir, JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: `p${i}` })),
      ),
    );
    assert.deepEqual(results.map((r) => r.code), Array(8).fill(0));
    const lines = readLines(dir);
    const r = verifyChain(lines);
    assert.equal(r.intact, true);
    assert.equal(r.count, 8);
    assert.deepEqual(lines.map((l) => parseEntry(l).seq), [1, 2, 3, 4, 5, 6, 7, 8]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("held lock gives exit 1, a gaps record and a stderr message without payload data", async () => {
  const dir = makeRepo(null);
  try {
    mkdirSync(join(dir, ".toolmark"), { recursive: true });
    writeFileSync(join(dir, ".toolmark", "ledger.lock"), "");
    const r = await runCollector(
      dir,
      JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "token=FAKE-SECRET-123" }),
    );
    assert.equal(r.code, 1);
    assert.notEqual(r.code, 2);
    assert.match(r.err, /could not record UserPromptSubmit/);
    assert.ok(!r.err.includes("FAKE-SECRET-123"));
    const gaps = readFileSync(join(dir, ".toolmark", "gaps.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(gaps.length, 1);
    assert.equal(gaps[0].event_name, "UserPromptSubmit");
    assert.ok(!JSON.stringify(gaps).includes("FAKE-SECRET-123"));
    assert.equal(readLines(dir).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("PostTaskExec and task_update for the same tick in parallel give one claim and one claim_source (10 runs)", async () => {
  for (let i = 0; i < 10; i++) {
    const dir = makeRepo("- [ ] 1. A\n- [ ] 2. B\n");
    try {
      // baseline snapshot from an in_progress update
      const base = { hook_event_name: "PostToolUse", tool_name: "task_update", tool_input: { taskId: "1. A", status: "in_progress" } };
      assert.equal(handleEvent(JSON.stringify(base), dir).exitCode, 0);
      writeFileSync(tasksPath(dir), "- [x] 1. A\n- [ ] 2. B\n");
      const exec = { hook_event_name: "PostTaskExec", spec_name: "probe-spec", task_name: "1. A", task_success: true };
      const upd = { hook_event_name: "PostToolUse", tool_name: "task_update", tool_input: { taskId: "1. A", status: "completed" } };
      const results = await Promise.all([runCollector(dir, JSON.stringify(exec)), runCollector(dir, JSON.stringify(upd))]);
      assert.deepEqual(results.map((r) => r.code), [0, 0], `run ${i}: ${results.map((r) => r.err).join("|")}`);
      const e = entriesOf(dir);
      assert.equal(e.filter((x) => x.type === "claim").length, 1, `run ${i}: claims`);
      assert.equal(e.filter((x) => x.type === "claim_source").length, 1, `run ${i}: claim_source`);
      assert.equal(verifyChain(readLines(dir)).intact, true);
      assert.ok(!existsSync(join(dir, ".toolmark", "gaps.jsonl")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("held tasks.lock gives exit 1, a gaps record and a neutral stderr message", async () => {
  const dir = makeRepo("- [ ] 1. A\n");
  try {
    mkdirSync(join(dir, ".toolmark"), { recursive: true });
    writeFileSync(join(dir, ".toolmark", "tasks.lock"), "");
    const ev = { hook_event_name: "PostTaskExec", spec_name: "probe-spec", task_name: "1. A" };
    const r = await runCollector(dir, JSON.stringify(ev));
    assert.equal(r.code, 1);
    assert.match(r.err, /could not record PostTaskExec/);
    const gaps = readFileSync(join(dir, ".toolmark", "gaps.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(gaps.length, 1);
    assert.equal(gaps[0].event_name, "PostTaskExec");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
