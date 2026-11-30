// Task 8: hook registration files for the Guard and the Gate (Requirements 4.1, 6.1).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { preToolUse, preTaskExec } from "./helpers/probe-payload.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, ".kiro", "hooks", f), "utf8");
const load = (f) => JSON.parse(read(f));

function startHook(command, payload, cwd) {
  // The command is the fixed text from the hook file; run it as a real process from `cwd`.
  const [exe, rel] = command.split(" ");
  assert.equal(exe, "node");
  return spawnSync(process.execPath, [path.join(ROOT, rel)], {
    cwd,
    input: JSON.stringify(payload),
    encoding: "utf8",
    timeout: 20000,
  });
}

test("guard hook file: one PreToolUse command hook, no matcher", () => {
  const f = load("toolmark-guard.json");
  assert.equal(f.version, "v1");
  assert.equal(f.hooks.length, 1);
  const h = f.hooks[0];
  assert.equal(h.trigger, "PreToolUse");
  assert.equal("matcher" in h, false);
  assert.deepEqual(h.action, { type: "command", command: "node src/guard.mjs" });
});

test("gate hook file: one PreTaskExec command hook", () => {
  const f = load("toolmark-gate.json");
  assert.equal(f.version, "v1");
  assert.equal(f.hooks.length, 1);
  const h = f.hooks[0];
  assert.equal(h.trigger, "PreTaskExec");
  assert.deepEqual(h.action, { type: "command", command: "node src/gate.mjs" });
});

test("guard command starts a real process and exits 0 on a src/ write", () => {
  const cmd = load("toolmark-guard.json").hooks[0].action.command;
  const payload = preToolUse("fs_write", { cwd: ROOT, tool_input: { path: "src/example.mjs", text: "x" } });
  const r = startHook(cmd, payload, ROOT);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "");
});

test("gate command starts a real process and exits 0 on an empty ledger", () => {
  const cmd = load("toolmark-gate.json").hooks[0].action.command;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tm-hooks-"));
  try {
    const payload = preTaskExec({ cwd: tmp, spec_name: path.join(tmp, ".kiro", "specs", "demo"), task_name: "1. First" });
    const r = startHook(cmd, payload, tmp);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, "");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("hook files hold no .env* file name", () => {
  for (const f of ["toolmark-guard.json", "toolmark-gate.json"]) {
    assert.doesNotMatch(read(f), /\.env/i);
  }
});
