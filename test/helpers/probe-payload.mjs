// Real hook payloads from docs/probes/*.events.jsonl. Tests change only cwd, tool_input or spec_name.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROBES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "docs", "probes");

function firstData(file, match) {
  const lines = fs.readFileSync(path.join(PROBES, file), "utf8").split("\n").filter(Boolean);
  for (const l of lines) {
    const d = JSON.parse(l).data;
    if (d && match(d)) return d;
  }
  throw new Error(`no matching event in ${file}`);
}

/** A real PreToolUse `data` object for fs_write or execute_pwsh, with optional overrides. */
export function preToolUse(tool, { cwd, tool_input } = {}) {
  const d = firstData("cell1-ide-sandbox-off.events.jsonl", (x) => x.hook_event_name === "PreToolUse" && x.tool_name === tool);
  return { ...d, ...(cwd !== undefined ? { cwd } : {}), ...(tool_input !== undefined ? { tool_input } : {}) };
}

/** A real PreTaskExec `data` object, with optional overrides. */
export function preTaskExec({ cwd, spec_name, task_name } = {}) {
  const d = firstData("cell6-ide-spec-tasks.events.jsonl", (x) => x.hook_event_name === "PreTaskExec");
  return {
    ...d,
    ...(cwd !== undefined ? { cwd } : {}),
    ...(spec_name !== undefined ? { spec_name } : {}),
    ...(task_name !== undefined ? { task_name } : {}),
  };
}
