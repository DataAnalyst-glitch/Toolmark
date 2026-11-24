// Hook entry point (design: Event handling (collector), Sequencing under parallel hooks).
// Reads one hook event JSON from stdin, appends ledger entries. Never exits 2, never runs a verifier.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { appendEntry, readLines } from "./append.mjs";
import { sha256Hex } from "./canon.mjs";
import { buildClaim, diffTicks } from "./extract.mjs";
import { parseEntry } from "./ledger.mjs";
import { withLock } from "./lock.mjs";
import { parseTasks } from "./tasks.mjs";
import { fingerprint, headSha } from "./tree.mjs";

const HANDLED = new Set(["PostToolUse", "PostTaskExec", "UserPromptSubmit", "Stop"]);
const MAX_TEXT = 2000;

const posix = (p) => p.replace(/\\/g, "/");
const clip = (s) => (typeof s === "string" && s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) : s);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function readEntries(dir) {
  const out = [];
  for (const line of readLines(dir)) {
    try {
      out.push(parseEntry(line));
    } catch {
      // a broken line is the verifier's job (ledger-verify); skip it here
    }
  }
  return out;
}

/** Payload for the hook_event entry: known fields only (redaction runs again inside appendEntry). */
function eventPayload(ev) {
  const p = { event_name: ev.hook_event_name };
  for (const k of ["session_id", "spec_name", "task_name", "task_success", "tool_name"]) {
    if (ev[k] !== undefined) p[k] = ev[k];
  }
  if (typeof ev.prompt === "string") p.prompt = clip(ev.prompt);
  if (isObj(ev.tool_input) && ev.tool_name === "task_update") p.tool_input = ev.tool_input;
  if (typeof ev.tool_response === "string" && ev.tool_name === "task_update") p.tool_response = clip(ev.tool_response);
  return p;
}

/** Candidate tasks.md files for this event: [{abs, rel}]. Empty array means none found. */
function tasksFiles(ev, dir) {
  const candidates = [];
  const sn = typeof ev.spec_name === "string" ? ev.spec_name : null;
  if (sn) {
    if (/^[\w.-]+$/.test(sn)) candidates.push(join(dir, ".kiro", "specs", sn, "tasks.md"));
    else candidates.push(isAbsolute(sn) ? sn : resolve(dir, sn));
  } else if (isObj(ev.tool_input) && typeof ev.tool_input.tasksFilePath === "string") {
    candidates.push(resolve(dir, ev.tool_input.tasksFilePath));
  }
  if (candidates.length === 0) {
    const specs = join(dir, ".kiro", "specs");
    try {
      for (const d of readdirSync(specs, { withFileTypes: true })) {
        if (d.isDirectory() && existsSync(join(specs, d.name, "tasks.md"))) {
          candidates.push(join(specs, d.name, "tasks.md"));
        }
      }
    } catch {
      // no specs folder
    }
  }
  return candidates.map((abs) => {
    const r = relative(dir, abs);
    return { abs, rel: posix(!r.startsWith("..") && !isAbsolute(r) ? r : abs) };
  });
}

function lastSnapshot(entries, rel) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.type === "tasks_snapshot" && e.payload && e.payload.specPath === rel) return e.payload;
  }
  return null;
}

const leadingId = (ref) => (typeof ref === "string" ? (ref.match(/^\d+(?:\.\d+)*/) ?? [null])[0] : null);

/**
 * Process one tasks.md for a task_update / PostTaskExec event.
 * Appends claim, claim_source, tasks_snapshot, capture_error entries as needed.
 */
function processTasksFile(ev, dir, file, hookSeq, source, env, lockOpts) {
  // One lock around read, diff and append so two hooks for the same tick cannot both see the old snapshot.
  // Order is always tasks.lock then ledger.lock (taken inside appendEntry).
  mkdirSync(join(dir, ".toolmark"), { recursive: true });
  withLock(join(dir, ".toolmark", "tasks.lock"), () => processTasksFileLocked(ev, dir, file, hookSeq, source, env, lockOpts), lockOpts);
}

function processTasksFileLocked(ev, dir, file, hookSeq, source, env, lockOpts) {
  let text = null;
  try {
    text = readFileSync(file.abs, "utf8");
  } catch {
    // handled below
  }
  const tasks = text === null ? [] : parseTasks(text);
  if (tasks.length === 0) {
    appendEntry(dir, "capture_error", {
      reason: text === null ? "tasks.md missing or unreadable" : "tasks.md has no recognizable task lines",
      specPath: file.rel,
      seqRef: hookSeq,
    }, lockOpts);
    return;
  }
  const entries = readEntries(dir);
  const snap = lastSnapshot(entries, file.rel);
  let before = snap ? snap.tasks : null;
  if (before === null) {
    // No baseline yet. A hook that names a completed task is the observed tick signal;
    // treat only that task as previously unticked. Otherwise just record a baseline.
    const named =
      ev.hook_event_name === "PostToolUse"
        ? ev.tool_input?.status === "completed" && leadingId(ev.tool_input?.taskId)
        : leadingId(ev.task_name);
    before = tasks.map((t) => ({ ...t, ticked: named && t.id === named ? false : t.ticked }));
  }
  const ticks = diffTicks(before, tasks);
  const sha = ticks.length > 0 ? headSha(dir) : null;
  const envNames = Object.keys(env).filter((n) => n.startsWith("KIRO_"));
  const claims = entries.filter((e) => e.type === "claim" && e.payload.specPath === file.rel);

  for (const t of ticks) {
    const claim = buildClaim(t, {
      time: new Date().toISOString(),
      baselineSha: sha,
      seqAtTick: hookSeq,
      specPath: file.rel,
      tickSource: source,
      event: ev,
      envNames,
    });
    appendEntry(dir, "claim", claim, lockOpts);
  }
  if (ticks.length === 0 && snap) {
    // Same tick reported by a second source: add the source to the latest Claim of a ticked task.
    const target = leadingId(ev.hook_event_name === "PostToolUse" ? ev.tool_input?.taskId : ev.task_name);
    const task = tasks.find((t) => t.id === target && t.ticked);
    if (task) {
      const latest = [...claims].reverse().find((c) => c.payload.taskId === task.id);
      if (latest) {
        const have = new Set([
          ...latest.payload.sources,
          ...entries.filter((e) => e.type === "claim_source" && e.payload.claimId === latest.payload.claimId).map((e) => e.payload.source),
        ]);
        if (!have.has(source)) appendEntry(dir, "claim_source", { claimId: latest.payload.claimId, source }, lockOpts);
      }
    }
  }
  appendEntry(dir, "tasks_snapshot", { specPath: file.rel, hash: sha256Hex(text), tasks }, lockOpts);
}

/**
 * Handle one hook event. Returns { exitCode, message? }; never exit code 2.
 * opts: { env, lockOpts }
 */
export function handleEvent(rawStdin, dir, opts = {}) {
  const env = opts.env ?? process.env;
  const lockOpts = opts.lockOpts ?? {};
  let eventName = "unknown";
  try {
    let ev = null;
    try {
      ev = JSON.parse(rawStdin);
    } catch {
      ev = null;
    }
    if (!isObj(ev) || typeof ev.hook_event_name !== "string") {
      appendEntry(dir, "capture_error", { reason: "hook event payload could not be parsed", bytes: String(rawStdin ?? "").length }, lockOpts);
      return { exitCode: 0 };
    }
    eventName = ev.hook_event_name;
    if (!HANDLED.has(eventName)) return { exitCode: 0 };
    if (eventName === "PostToolUse" && ev.tool_name !== "task_update") return { exitCode: 0 };

    const hook = appendEntry(dir, "hook_event", eventPayload(ev), lockOpts);

    if (eventName === "Stop") {
      appendEntry(dir, "tree_snapshot", { fingerprint: fingerprint(dir) }, lockOpts);
    } else if (eventName === "PostToolUse" || eventName === "PostTaskExec") {
      const source = eventName === "PostToolUse" ? "task_update_hook" : "post_task_exec_hook";
      const files = tasksFiles(ev, dir);
      if (files.length === 0) {
        appendEntry(dir, "capture_error", { reason: "no tasks.md found", seqRef: hook.seq }, lockOpts);
      }
      for (const f of files) processTasksFile(ev, dir, f, hook.seq, source, env, lockOpts);
    }
    return { exitCode: 0 };
  } catch (err) {
    // Message carries only the error class and code, never payload data.
    const reason = `${err?.name ?? "Error"}${err?.code ? ` ${err.code}` : ""}`;
    try {
      mkdirSync(join(dir, ".toolmark"), { recursive: true });
      appendFileSync(
        join(dir, ".toolmark", "gaps.jsonl"),
        JSON.stringify({ ts: new Date().toISOString(), event_name: eventName, reason }) + "\n",
      );
    } catch {
      // nothing more can be recorded
    }
    return { exitCode: 1, message: `toolmark collector: could not record ${eventName} event (${reason})` };
  }
}

function main() {
  let raw = "";
  try {
    raw = readFileSync(0, "utf8");
  } catch {
    raw = "";
  }
  const r = handleEvent(raw, process.cwd());
  if (r.message) process.stderr.write(r.message + "\n");
  process.exitCode = r.exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
