// PreToolUse guard (FR-8). classify() is pure; the entry reads stdin, calls it and sets an exit code.
// Blocks agent writes to the Ledger, the verifier config, Toolmark hook files and owner-held tests.
// Matches only the declared path keys and the shell command, never the whole tool_input (probe P10).
// Writes nothing, runs nothing, prints nothing on stdout.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { defaultConfigPath, loadConfig } from "./config.mjs";
import { finish, readPayload } from "./hookio.mjs";
import { literalPrefix, matchesAny } from "./ownertests.mjs";

/** Tool names and the tool_input keys that hold a target path or a command (docs/probes/p10-pretooluse-exit2.md). */
export const GUARD_TOOLS = Object.freeze({
  write: Object.freeze([
    Object.freeze({ name: "fs_write", keys: Object.freeze(["path"]) }),
    Object.freeze({ name: "fs_append", keys: Object.freeze(["path"]) }),
    Object.freeze({ name: "str_replace", keys: Object.freeze(["path"]) }),
    Object.freeze({ name: "delete_file", keys: Object.freeze(["targetFile"]) }),
    Object.freeze({ name: "semantic_rename", keys: Object.freeze(["path"]) }),
    Object.freeze({ name: "smart_relocate", keys: Object.freeze(["sourcePath", "destinationPath"]) }),
    Object.freeze({ name: "task_update", keys: Object.freeze(["tasksFilePath"]) }),
  ]),
  shell: Object.freeze([Object.freeze({ name: "execute_pwsh", keys: Object.freeze(["command"]) })]),
});

export const GUARD_MESSAGE = (kind) =>
  `Toolmark guard: a write to ${kind} was blocked. The Owner holds this path; make this change in a terminal.`;

const slash = (s) => s.replace(/\\/g, "/");

function inside(dir, p) {
  return p === dir || p.startsWith(dir.endsWith("/") ? dir : dir + "/");
}

function classifyFile(abs, ctx) {
  const fold = (s) => (ctx.win ? s.toLowerCase() : s);
  const n = fold(slash(abs));
  const configDir = fold(slash(path.resolve(ctx.configDir)));
  const rootAbs = path.resolve(ctx.root);
  if (inside(configDir, n)) return "the verifier config";
  if (inside(fold(slash(path.join(rootAbs, ".toolmark"))), n)) return "the ledger";
  const hooksDir = fold(slash(path.join(rootAbs, ".kiro", "hooks")));
  const dir = n.slice(0, n.lastIndexOf("/"));
  const base = n.slice(n.lastIndexOf("/") + 1);
  if (dir === hooksDir && /^toolmark-.*\.json$/.test(base)) return "a Toolmark hook file";
  const rel = slash(path.relative(rootAbs, abs));
  if (rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel) && matchesAny(rel, ctx.ownerTests ?? [], ctx.win)) {
    return "an owner-held test";
  }
  return null;
}

function classifyShell(command, ctx) {
  const text = slash(command).toLowerCase();
  const configDir = slash(path.resolve(ctx.configDir)).toLowerCase();
  if (/(^|[^\w.-])\.toolmark\/configs(?![\w-])/.test(text) || text.includes(configDir)) return "the verifier config";
  if (/(^|[^\w.-])\.toolmark(?![\w-])/.test(text)) return "the ledger";
  if (/\.kiro\/hooks\/toolmark-/.test(text)) return "a Toolmark hook file";
  for (const g of ctx.ownerTests ?? []) {
    const prefix = literalPrefix(g).replace(/^(\.\/)+/, "").toLowerCase();
    if (prefix !== "" && text.includes(prefix)) return "an owner-held test";
  }
  if (/cli\.mjs["']?\s+["']?(verify|allow)(?![\w-])/.test(text)) return "an owner command";
  return null;
}

/** Returns null (allow) or the kind of protected thing the call would write. */
export function classify(payload, ctx) {
  if (!payload || typeof payload !== "object") return null;
  const name = payload.tool_name;
  const input = payload.tool_input;
  if (typeof name !== "string" || !input || typeof input !== "object") return null;
  const w = GUARD_TOOLS.write.find((t) => t.name === name);
  if (w) {
    const base = typeof payload.cwd === "string" && payload.cwd !== "" ? payload.cwd : ctx.root;
    for (const key of w.keys) {
      const value = input[key];
      if (typeof value !== "string" || value === "") continue;
      const kind = classifyFile(path.resolve(base, slash(value)), ctx);
      if (kind) return kind;
    }
    return null;
  }
  const s = GUARD_TOOLS.shell.find((t) => t.name === name);
  if (s) {
    for (const key of s.keys) {
      const value = input[key];
      if (typeof value !== "string" || value === "") continue;
      const kind = classifyShell(value, ctx);
      if (kind) return kind;
    }
  }
  return null;
}

function run() {
  try {
    const r = readPayload(0);
    if (!r.ok) return finish(0, `Toolmark guard: payload not usable (${r.cause}); not blocking.`);
    const { payload } = r;
    const name = payload.tool_name;
    const guarded = [...GUARD_TOOLS.write, ...GUARD_TOOLS.shell].some((t) => t.name === name);
    if (!guarded) return finish(0);
    const root = process.cwd();
    const configFile = defaultConfigPath(root);
    const loaded = loadConfig(configFile, { root });
    const ownerTests = loaded.ok && Array.isArray(loaded.config.ownerTests) ? loaded.config.ownerTests : [];
    const kind = classify(payload, {
      root,
      win: process.platform === "win32",
      ownerTests,
      configDir: path.dirname(configFile),
    });
    if (kind) return finish(2, GUARD_MESSAGE(kind));
    if (!loaded.ok) return finish(0, "Toolmark guard: verifier config not usable; owner-held tests not protected.");
    return finish(0);
  } catch (e) {
    return finish(0, `Toolmark guard: payload not usable (${e?.message ?? "error"}); not blocking.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) run();
