import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sha256Hex } from "./canon.mjs";

const isWin = process.platform === "win32";
const norm = (p) => (isWin ? p.toLowerCase() : p);

/** Real path of target: realpath of the nearest existing parent, plus the rest. */
function realTarget(target) {
  let cur = path.resolve(target);
  const rest = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(cur), ...rest.reverse());
    } catch (e) {
      const parent = path.dirname(cur);
      if (parent === cur) return path.resolve(target);
      rest.push(path.basename(cur));
      cur = parent;
    }
  }
}

function realRoot(root) {
  try {
    return fs.realpathSync.native(path.resolve(root));
  } catch {
    return path.resolve(root);
  }
}

function isInside(root, target) {
  const rel = path.relative(norm(realRoot(root)), norm(realTarget(target)));
  if (rel === "") return true;
  return !(rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel));
}

function underKiro(target) {
  const has = (p) => p.split(/[\\/]+/).some((s) => norm(s) === ".kiro");
  return has(path.resolve(target)) || has(realTarget(target));
}

const isArgv = (a) =>
  Array.isArray(a) && a.length > 0 && a.every((s) => typeof s === "string" && s.length > 0);

/** <home>/.toolmark/configs/<first 12 hex of sha256(absolute repo path)>.json */
export function defaultConfigPath(root) {
  const id = sha256Hex(path.resolve(root)).slice(0, 12);
  return path.join(os.homedir(), ".toolmark", "configs", `${id}.json`);
}

/** True iff argv equals an allowlist entry element by element. */
export function isAllowed(config, argv) {
  if (!config || !Array.isArray(config.allowlist) || !Array.isArray(argv)) return false;
  return config.allowlist.some(
    (e) => Array.isArray(e) && e.length === argv.length && e.every((s, i) => s === argv[i])
  );
}

function validate(c) {
  const errors = [];
  if (c === null || typeof c !== "object" || Array.isArray(c)) {
    return ["config must be a JSON object"];
  }
  if (c.version !== 1) errors.push("version must be 1");
  if (!Number.isInteger(c.timeoutSeconds) || c.timeoutSeconds < 1 || c.timeoutSeconds > 3600) {
    errors.push("timeoutSeconds must be an integer from 1 to 3600");
  }
  let listOk = Array.isArray(c.allowlist);
  if (!listOk) errors.push("allowlist must be an array of argv arrays");
  else {
    c.allowlist.forEach((e, i) => {
      if (!isArgv(e)) errors.push(`allowlist[${i}] must be an array of non-empty strings`);
    });
  }
  const checkArgv = (where, argv) => {
    if (!isArgv(argv)) errors.push(`${where}.argv must be an array of non-empty strings`);
    else if (listOk && !isAllowed(c, argv)) {
      errors.push(`${where}.argv is not in the allowlist: ${JSON.stringify(argv)}`);
    }
  };
  const checkPass = (where, v) => {
    if (v.passExitCode !== undefined && !Number.isInteger(v.passExitCode)) {
      errors.push(`${where}.passExitCode must be an integer`);
    }
  };
  if (c.ownerTests !== undefined) {
    if (!Array.isArray(c.ownerTests)) errors.push("ownerTests must be an array of repo-relative globs");
    else {
      c.ownerTests.forEach((g, i) => {
        const where = `ownerTests[${i}]`;
        if (typeof g !== "string" || g.length === 0) errors.push(`${where} must be a non-empty string`);
        else if (/^[\\/]/.test(g)) errors.push(`${where} must not start with / or \\`);
        else if (/^[A-Za-z]:/.test(g)) errors.push(`${where} must not start with a drive letter`);
        else if (g.split(/[\\/]+/).includes("..")) errors.push(`${where} must not have a .. segment`);
      });
    }
  }
  if (c.defaultTest !== undefined) {
    const d = c.defaultTest;
    if (d === null || typeof d !== "object" || Array.isArray(d)) {
      errors.push("defaultTest must be an object");
    } else {
      checkArgv("defaultTest", d.argv);
      checkPass("defaultTest", d);
      if (!Array.isArray(d.coveredTasks) || !d.coveredTasks.every((s) => typeof s === "string")) {
        errors.push("defaultTest.coveredTasks must be an array of strings");
      }
    }
  }
  if (c.tasks !== undefined) {
    if (c.tasks === null || typeof c.tasks !== "object" || Array.isArray(c.tasks)) {
      errors.push("tasks must be an object");
    } else {
      for (const [id, t] of Object.entries(c.tasks)) {
        const where = `tasks.${id}`;
        if (t === null || typeof t !== "object" || Array.isArray(t)) {
          errors.push(`${where} must be an object`);
          continue;
        }
        if (t.ownerDecision !== undefined) {
          if (t.ownerDecision !== true) errors.push(`${where}.ownerDecision must be true`);
          else if (typeof t.promptMatch !== "string" || t.promptMatch.length === 0) {
            errors.push(`${where}.promptMatch must be a non-empty string`);
          }
        }
        if (t.type !== undefined) {
          if (t.type === "T-test") {
            checkArgv(where, t.argv);
            checkPass(where, t);
          } else if (t.type === "T-file") {
            if (typeof t.path !== "string" || t.path.length === 0) {
              errors.push(`${where}.path must be a non-empty string`);
            }
          } else errors.push(`${where}.type must be "T-test" or "T-file"`);
        } else if (t.ownerDecision !== true) {
          errors.push(`${where} needs a type or ownerDecision`);
        }
      }
    }
  }
  return errors;
}

/** Returns a problem string when file is not a valid config target, else null. */
export function configTargetProblem(root, file) {
  if (typeof file !== "string" || file.length === 0) return "config path must be a non-empty string";
  if (isInside(root, file)) return `config must be outside the repository root: ${path.resolve(file)}`;
  if (underKiro(file)) return `config must not be under a .kiro directory: ${path.resolve(file)}`;
  return null;
}

/** Never throws. opts.root defaults to process.cwd(). */
export function loadConfig(file, opts = {}) {
  try {
    const root = opts.root ?? process.cwd();
    if (typeof file !== "string" || file.length === 0) {
      return { ok: false, errors: ["config path must be a non-empty string"] };
    }
    if (isInside(root, file)) {
      return { ok: false, errors: [`config must be outside the repository root: ${path.resolve(file)}`] };
    }
    if (underKiro(file)) {
      return { ok: false, errors: [`config must not be under a .kiro directory: ${path.resolve(file)}`] };
    }
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch (e) {
      return { ok: false, errors: [`cannot read config: ${e.code ?? e.message}`] };
    }
    let config;
    try {
      config = JSON.parse(text);
    } catch (e) {
      return { ok: false, errors: [`config is not valid JSON: ${e.message}`] };
    }
    const errors = validate(config);
    return errors.length ? { ok: false, errors } : { ok: true, config };
  } catch (e) {
    return { ok: false, errors: [`config load failed: ${e.message}`] };
  }
}

/** Explicit tasks[taskId] with type, else defaultTest if covered, else null. */
export function resolveVerifier(config, taskId) {
  const t = config?.tasks && Object.hasOwn(config.tasks, taskId) ? config.tasks[taskId] : undefined;
  if (t && typeof t.type === "string") {
    if (t.type === "T-test") return { ...t, passExitCode: t.passExitCode ?? 0 };
    return { ...t };
  }
  const d = config?.defaultTest;
  if (d && Array.isArray(d.coveredTasks) && d.coveredTasks.includes(taskId)) {
    return { type: "T-test", argv: d.argv, passExitCode: d.passExitCode ?? 0 };
  }
  return null;
}
