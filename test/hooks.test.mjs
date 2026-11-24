import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const hookFile = fileURLToPath(new URL(".kiro/hooks/toolmark-collect.json", root));
const cfg = JSON.parse(readFileSync(hookFile, "utf8"));

test("hook file has version v1 and exactly four hooks", () => {
  assert.equal(cfg.version, "v1");
  assert.equal(cfg.hooks.length, 4);
});

test("the four entries match the design table", () => {
  const expected = [
    ["toolmark-collect-prompt", "UserPromptSubmit", undefined],
    ["toolmark-collect-task-update", "PostToolUse", "task_update"],
    ["toolmark-collect-task-exec", "PostTaskExec", undefined],
    ["toolmark-collect-stop", "Stop", undefined],
  ];
  const actual = cfg.hooks.map((h) => [h.name, h.trigger, h.matcher]);
  assert.deepEqual(actual, expected);
  for (const h of cfg.hooks) {
    assert.deepEqual(h.action, { type: "command", command: "node src/collector.mjs" });
  }
});

test("no other trigger, no file-event triggers", () => {
  const triggers = new Set(cfg.hooks.map((h) => h.trigger));
  assert.deepEqual([...triggers].sort(), ["PostTaskExec", "PostToolUse", "Stop", "UserPromptSubmit"]);
  assert.ok(!triggers.has("PostFileSave"));
  assert.ok(!triggers.has("PostFileCreate"));
});

test(".kiro is not ignored in .gitignore", () => {
  const lines = readFileSync(fileURLToPath(new URL(".gitignore", root)), "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  assert.ok(!lines.some((l) => /^\/?\.kiro(\/|\*)?$/.test(l)));
});
