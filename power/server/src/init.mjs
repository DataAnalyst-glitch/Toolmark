// `init` (FR-17): propose a Verifier_Config from tasks.md and package.json, write it after Approval.
// Runs nothing and imports no child_process. Command text is matched against one exact form only.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { askApproval } from "./approval.mjs";
import { configTargetProblem, defaultConfigPath, loadConfig } from "./config.mjs";
import { safePath } from "./run.mjs";
import { parseTasks } from "./tasks.mjs";

export const LABEL_TASKS = "from tasks.md (agent-writable)";
export const LABEL_PACKAGE = "from package.json (agent-writable)";
const SKIP_REASON = "one verifier per task";
const SPEC_NAME = /^[A-Za-z0-9._-]+$/;
const TEST_FORM = /^node --test (\S+)$/;
const PATH_EXT = /\.[A-Za-z0-9]{1,5}$/;

function asFilePath(span, root) {
  if (/\s/.test(span) || /[*?<>|":]/.test(span)) return null;
  const p = span.startsWith("./") ? span.slice(2) : span;
  const last = p.split(/[\\/]+/).pop();
  if (!PATH_EXT.test(last)) return null;
  return safePath(root, p) === null ? null : p;
}

/** @returns {{tests: {taskId: string, argv: string[]}[], files: {taskId: string, path: string}[], skipped: {taskId: string, path: string, reason: string}[]}} */
export function proposeFromTasks(text, root = process.cwd()) {
  const out = { tests: [], files: [], skipped: [] };
  if (typeof text !== "string") return out;
  const lines = text.split(/\r?\n/);
  const tasks = parseTasks(text);
  const seen = new Set();
  tasks.forEach((task, i) => {
    const end = i + 1 < tasks.length ? tasks[i + 1].line - 1 : lines.length;
    const block = lines.slice(task.line - 1, end).join("\n");
    const spans = [...block.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
    let chosen = null;
    for (const s of spans) {
      const m = TEST_FORM.exec(s);
      if (m && !m[1].startsWith("-") && safePath(root, m[1]) !== null) {
        chosen = { kind: "test", span: s, path: m[1] };
        break;
      }
    }
    if (!chosen) {
      for (const s of spans) {
        const p = asFilePath(s, root);
        if (p !== null) {
          chosen = { kind: "file", span: s, path: p };
          break;
        }
      }
    }
    if (!chosen) return;
    if (seen.has(task.id)) return;
    seen.add(task.id);
    if (chosen.kind === "test") out.tests.push({ taskId: task.id, argv: ["node", "--test", chosen.path] });
    else out.files.push({ taskId: task.id, path: chosen.path });
    for (const s of spans) {
      if (s === chosen.span) continue;
      const p = asFilePath(s, root);
      if (p !== null && p !== chosen.path) out.skipped.push({ taskId: task.id, path: p, reason: SKIP_REASON });
    }
  });
  return out;
}

/** @returns {{argv: string[]} | {argv: null, reason: string}} */
export function proposeDefaultTest(pkgText, root = process.cwd()) {
  let pkg;
  try {
    pkg = JSON.parse(pkgText);
  } catch {
    return { argv: null, reason: "package.json is missing or not valid JSON" };
  }
  const s = pkg?.scripts?.test;
  if (typeof s !== "string") return { argv: null, reason: "package.json has no scripts.test" };
  if (s === "node --test") return { argv: ["node", "--test"] };
  const m = /^node --test (\S+)$/.exec(s);
  if (m && !m[1].startsWith("-") && safePath(root, m[1]) !== null) return { argv: ["node", "--test", m[1]] };
  return { argv: null, reason: "scripts.test is not of the form node --test [path]" };
}

/** p: {tests, files, defaultArgv?}. Duplicate task ids keep the first. */
export function buildConfig(p) {
  const tasks = {};
  const allow = [];
  const addAllow = (argv) => {
    if (!allow.some((a) => JSON.stringify(a) === JSON.stringify(argv))) allow.push(argv);
  };
  for (const t of p.tests ?? []) {
    if (Object.hasOwn(tasks, t.taskId)) continue;
    tasks[t.taskId] = { type: "T-test", argv: t.argv, passExitCode: 0 };
    addAllow(t.argv);
  }
  for (const f of p.files ?? []) {
    if (Object.hasOwn(tasks, f.taskId)) continue;
    tasks[f.taskId] = { type: "T-file", path: f.path };
  }
  const config = { version: 1, timeoutSeconds: 120, allowlist: allow };
  if (p.defaultArgv) {
    addAllow(p.defaultArgv);
    config.defaultTest = { argv: p.defaultArgv, passExitCode: 0, coveredTasks: [] };
  }
  config.tasks = tasks;
  return config;
}

function listSpecs(root) {
  try {
    return readdirSync(join(root, ".kiro", "specs"), { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(root, ".kiro", "specs", d.name, "tasks.md")))
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
}

/** opts: { root, spec, configPath, stdin, isTTY, write }. Returns the exit code. */
export async function runInit(opts = {}) {
  const root = opts.root ?? process.cwd();
  const write = opts.write ?? ((s) => process.stdout.write(s + "\n"));
  const stdin = opts.stdin ?? process.stdin;
  const isTTY = opts.isTTY ?? Boolean(process.stdin.isTTY);

  const specs = listSpecs(root);
  let spec = opts.spec;
  if (spec !== undefined) {
    if (typeof spec !== "string" || !SPEC_NAME.test(spec) || !specs.includes(spec)) {
      write(`init: spec not found: ${String(spec)}`);
      specs.forEach((s) => write(`  ${s}`));
      return 1;
    }
  } else if (specs.length === 1) {
    spec = specs[0];
  } else if (specs.length === 0) {
    write("init: no .kiro/specs/*/tasks.md found; nothing written");
    return 1;
  } else {
    write("init: several specs found; pass --spec <name>. Nothing written.");
    specs.forEach((s) => write(`  ${s}`));
    return 1;
  }

  const tasksText = readFileSync(join(root, ".kiro", "specs", spec, "tasks.md"), "utf8");
  let pkgText = "";
  try {
    pkgText = readFileSync(join(root, "package.json"), "utf8");
  } catch {
    // no package.json: no default test proposed
  }
  const prop = proposeFromTasks(tasksText, root);
  const def = proposeDefaultTest(pkgText, root);

  write(`Proposals for spec ${spec} (nothing has run):`);
  for (const t of prop.tests) write(`- task ${t.taskId} T-test ${JSON.stringify(t.argv)}  ${LABEL_TASKS}`);
  for (const f of prop.files) write(`- task ${f.taskId} T-file ${f.path}  ${LABEL_TASKS}`);
  if (def.argv) {
    write(`- defaultTest ${JSON.stringify(def.argv)}  ${LABEL_PACKAGE}`);
    write("  It covers no task until you list task ids in coveredTasks.");
  }
  for (const s of prop.skipped) write(`  skipped task ${s.taskId}: ${s.path} (${s.reason})`);

  const count = prop.tests.length + prop.files.length + (def.argv ? 1 : 0);
  if (count === 0) {
    write(`0 proposals: no exact-form "node --test <path>" command and no file path in the tasks, and ${def.reason}. Nothing written.`);
    return 0;
  }

  const target = opts.configPath ?? defaultConfigPath(root);
  const problem = configTargetProblem(root, target);
  if (problem) {
    write(`init: ${problem}`);
    return 1;
  }
  if (existsSync(target)) {
    write(`config exists; left unchanged: ${target}`);
    return 1;
  }

  write(`Target: ${target}`);
  const approved = await askApproval({
    stdin,
    isTTY,
    write: (s) => process.stdout.write(s),
    prompt: "Type YES (capital letters) to write the config above: ",
  });
  if (!approved) {
    write("\nNot approved. Nothing was written.");
    return 1;
  }

  const config = buildConfig({ tests: prop.tests, files: prop.files, defaultArgv: def.argv ?? null });
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, JSON.stringify(config, null, 2) + "\n", { flag: "wx" });
  } catch (e) {
    if (e.code === "EEXIST") {
      write(`config exists; left unchanged: ${target}`);
      return 1;
    }
    throw e;
  }
  write(`Wrote ${target}`);
  const loaded = loadConfig(target, { root });
  if (!loaded.ok) {
    loaded.errors.forEach((e) => write(`config error: ${e}`));
    return 1;
  }
  write("Config loads without errors. Next: node src/cli.mjs verify");
  return 0;
}
