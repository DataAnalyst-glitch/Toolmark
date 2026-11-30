// Feature: toolmark-loop, Requirement 11 (FR-14 Power). Sub-task 7.1: the build script and the copy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENTRIES, build, closure, localImports } from "../scripts/build-power.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const POWER_SERVER = join(ROOT, "power", "server");

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out.sort();
}

const rel = (base, p) => relative(base, p).replace(/\\/g, "/");

test("closure lists every local import of the entries and the coverage JSON", () => {
  const list = closure(ENTRIES, ROOT);
  assert.deepEqual(list, [...list].sort());
  for (const e of ENTRIES) assert.ok(list.includes(e), `entry ${e}`);
  assert.ok(list.includes("src/report/probe-coverage.json"));
  for (const file of list.filter((f) => f.endsWith(".mjs"))) {
    for (const spec of localImports(readFileSync(join(ROOT, file), "utf8"))) {
      const target = rel(ROOT, resolve(ROOT, dirname(file), spec));
      assert.ok(list.includes(target), `${file} imports ${spec} (${target}) which is not listed`);
    }
  }
});

test("localImports finds from, export-from, side-effect and dynamic imports", () => {
  const text = [
    'import a from "./a.mjs";',
    'import {\n  b,\n} from "../b.mjs";',
    'export * from "./c.mjs";',
    'export { d } from "./d.mjs";',
    'import "./e.mjs";',
    'const f = await import("./f.mjs");',
    'import x from "node:fs";',
    '// import z from "./commented.mjs";',
    '/* from "./block.mjs" */',
  ].join("\n");
  assert.deepEqual(localImports(text).sort(), ["../b.mjs", "./a.mjs", "./c.mjs", "./d.mjs", "./e.mjs", "./f.mjs"]);
});

test("power/server equals a fresh build into a temp folder, byte for byte", () => {
  const tmp = mkdtempSync(join(tmpdir(), "toolmark-power-"));
  try {
    build(tmp, ROOT);
    const fresh = walk(tmp);
    const have = walk(join(POWER_SERVER, "src"));
    assert.deepEqual(have.map((p) => rel(POWER_SERVER, p)), fresh.map((p) => rel(tmp, p)));
    for (let i = 0; i < fresh.length; i++) {
      assert.ok(readFileSync(have[i]).equals(readFileSync(fresh[i])), `differs: ${rel(tmp, fresh[i])}`);
    }
    for (const p of fresh) assert.ok(!readFileSync(p, "utf8").includes("\r"), `CR in ${rel(tmp, p)}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("the copy imports nothing outside power/server", () => {
  const base = join(POWER_SERVER, "src");
  for (const file of walk(base).filter((f) => f.endsWith(".mjs"))) {
    for (const spec of localImports(readFileSync(file, "utf8"))) {
      const target = resolve(dirname(file), spec);
      assert.ok(rel(base, target) && !rel(base, target).startsWith(".."), `${rel(POWER_SERVER, file)} imports ${spec}`);
      assert.ok(statSync(target).isFile(), `${rel(POWER_SERVER, file)} imports missing ${spec}`);
    }
  }
});

// Sub-task 7.2: plugin.json, mcp.json, the setup skill, and the self-contained start.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";

const POWER = join(ROOT, "power");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const SKILL = () => readFileSync(join(POWER, "skills", "toolmark-setup", "SKILL.md"), "utf8").replace(/\r\n/g, "\n");

test("plugin.json has the required non-empty keys and a keywords array", () => {
  const p = readJson(join(POWER, "plugin.json"));
  for (const k of ["$schema", "name", "version", "description"]) {
    assert.equal(typeof p[k], "string", k);
    assert.ok(p[k].trim().length > 0, k);
  }
  assert.ok(p.author && typeof p.author.name === "string" && p.author.name.trim().length > 0, "author.name");
  assert.ok(Array.isArray(p.keywords) && p.keywords.length > 0);
  for (const k of p.keywords) assert.ok(typeof k === "string" && k.length > 0);
});

test("the server starts as mcp.json says, from a copy of the power folder, and lists two tools", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "toolmark-power-start-"));
  try {
    const copy = join(tmp, "power");
    const ws = join(tmp, "ws");
    cpSync(POWER, copy, { recursive: true });
    mkdirSync(ws);
    const srv = readJson(join(copy, "mcp.json")).mcpServers.toolmark;
    assert.equal(srv.command, "node");
    assert.equal(srv.args[0], "server/src/mcp.mjs");
    const child = spawn(process.execPath, [...srv.args, "--root", ws], { cwd: copy, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }) + "\n");
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n");
    const reply = await new Promise((resolveP, reject) => {
      const timer = setTimeout(() => reject(new Error(`no tools/list answer; got: ${out}`)), 15000);
      const check = () => {
        const line = out.split("\n").find((l) => l.includes('"id":2'));
        if (line) { clearTimeout(timer); resolveP(JSON.parse(line)); }
      };
      child.stdout.on("data", check);
      child.on("error", reject);
    });
    child.stdin.end();
    child.kill();
    assert.deepEqual(reply.result.tools.map((t) => t.name).sort(), ["toolmark_report", "toolmark_verdicts"]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("the skill has three steps, three 'You should see' lines, the reload sentence and the wording rules", () => {
  const text = SKILL();
  assert.equal((text.match(/^## Step \d/gm) ?? []).length, 3);
  assert.equal((text.match(/^You should see/gm) ?? []).length, 3);
  const steps = text.split(/^## Step \d.*$/m).slice(1);
  assert.equal(steps.length, 3);
  for (const s of steps) assert.ok(/^You should see/m.test(s), "each step has its line");
  const low = text.toLowerCase();
  assert.ok(low.includes("reload the window") && text.includes("Agent Hooks panel"));
  for (const w of ["no safe state", "unknown is not safe", "tamper-evident", "not tamper-proof", "no uniqueness claim"]) {
    assert.ok(low.includes(w), w);
  }
  assert.ok(low.includes("only after the user"), "approval before writing");
  assert.ok(text.includes("cli.mjs init"));
});

test("hooks embedded in the skill equal the committed collect hook after the command prefix", () => {
  const m = SKILL().match(/```json\n([\s\S]*?)\n```/);
  assert.ok(m, "json block");
  const embedded = JSON.parse(m[1].replaceAll("node <server-dir>/src/collector.mjs", "node src/collector.mjs"));
  assert.deepEqual(embedded, readJson(join(ROOT, ".kiro", "hooks", "toolmark-collect.json")));
  assert.ok(m[1].includes("node <server-dir>/src/collector.mjs"));
});

test("power/ holds no .env* file name and the setup files exist", () => {
  for (const f of ["plugin.json", "mcp.json", join("skills", "toolmark-setup", "SKILL.md")]) {
    assert.ok(existsSync(join(POWER, f)), f);
  }
  for (const p of walk(POWER)) assert.ok(!/^\.env/i.test(p.split(/[\\/]/).pop()), p);
});
