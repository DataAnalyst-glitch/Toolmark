// toolmark-loop checkpoint (task 9): static checks over package.json, src/, the loop tasks.md and file names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const full = join(dir, name);
    out.push(full);
    if (statSync(full).isDirectory()) walk(full, out);
  }
  return out;
}

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("package.json: no dependencies, only fast-check as devDependency", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.dependencies, undefined);
  assert.deepEqual(Object.keys(pkg.devDependencies ?? {}), ["fast-check"]);
  assert.equal(pkg.peerDependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
});

test("src/: no --yes or --force option and no env variable that skips Approval", () => {
  const files = walk(join(root, "src")).filter((f) => f.endsWith(".mjs"));
  assert.ok(files.length > 0);
  for (const f of files) {
    // The one allowed use: git's own flag in `git worktree remove --force` (beforeafter.mjs), not an Owner option.
    const text = stripComments(readFileSync(f, "utf8")).replace(/"worktree",\s*"remove",\s*"--force"/g, "");
    const rel = relative(root, f);
    assert.doesNotMatch(text, /--yes\b|--force\b|["']-y["']/, `${rel} has a skip option`);
    const names = [...text.matchAll(/\benv(?:\.([A-Za-z_]\w*)|\[\s*["']([^"']+)["']\s*\])/g)].map((m) => m[1] ?? m[2]);
    for (const n of names) {
      assert.doesNotMatch(n, /YES|FORCE|SKIP|ASSUME|AUTO|NONINTERACTIVE|APPROV|CONFIRM|BYPASS/i, `${rel} reads env ${n}`);
    }
  }
});

function localImports(file) {
  const text = stripComments(readFileSync(file, "utf8"));
  const specs = new Set();
  for (const m of text.matchAll(/\bfrom\s*["']([^"']+)["']/g)) specs.add(m[1]);
  for (const m of text.matchAll(/^\s*import\s*["']([^"']+)["']/gm)) specs.add(m[1]);
  for (const m of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) specs.add(m[1]);
  return [...specs];
}

function closure(entry) {
  const seen = new Set();
  const builtins = new Set();
  const stack = [join(root, entry)];
  while (stack.length > 0) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const s of localImports(f)) {
      if (s.startsWith(".")) {
        const target = resolve(dirname(f), s);
        if (target.endsWith(".mjs") || target.endsWith(".js")) stack.push(target);
      } else {
        builtins.add(s);
      }
    }
  }
  return { files: [...seen], builtins: [...builtins] };
}

for (const entry of ["src/guard.mjs", "src/gate.mjs", "src/mcp.mjs"]) {
  test(`import graph of ${entry} avoids append, run, tree and child_process`, () => {
    const { files, builtins } = closure(entry);
    const names = files.map((f) => relative(root, f).replace(/\\/g, "/"));
    assert.ok(names.includes(entry));
    for (const bad of ["src/append.mjs", "src/run.mjs", "src/tree.mjs"]) {
      assert.ok(!names.includes(bad), `${entry} reaches ${bad}`);
    }
    assert.ok(!builtins.some((b) => /(^|:)child_process$/.test(b)), `${entry} reaches child_process`);
    for (const f of files) {
      for (const s of localImports(f)) {
        assert.doesNotMatch(s, /^(node:)?child_process$/, `${relative(root, f)} imports child_process`);
      }
    }
  });
}

test("guard, gate and mcp contain no file-writing calls", () => {
  const call = /\b(writeFile|appendFile|mkdir|rm|rename|unlink|rmdir|copyFile|truncate)(Sync)?\s*\(/;
  const named = /\b(writeFile|appendFile|mkdir|rm|rename|unlink|rmdir|copyFile|truncate)(Sync)?\b[^"'\n]*\}\s*from\s*["'](node:)?fs/;
  for (const f of ["src/guard.mjs", "src/gate.mjs", "src/mcp.mjs"]) {
    const text = stripComments(read(f));
    assert.doesNotMatch(text, call, `${f} calls a write function`);
    assert.doesNotMatch(text, named, `${f} imports a write function`);
    assert.doesNotMatch(text, /\bfs\.(promises\.)?(writeFile|appendFile|mkdir|rm|rename|unlink|rmdir)/, `${f} uses fs write`);
  }
});

test("every leaf task in the loop tasks.md names a Check test file that exists", () => {
  const lines = read(".kiro/specs/toolmark-loop/tasks.md").split(/\r?\n/);
  const taskRe = /^\s*- \[[ x~\-]\] (\d+(?:\.\d+)*)\.?\s/;
  const tasks = [];
  lines.forEach((l, i) => {
    const m = taskRe.exec(l);
    if (m) tasks.push({ id: m[1], start: i });
  });
  assert.ok(tasks.length >= 9);
  tasks.forEach((t, i) => {
    t.end = i + 1 < tasks.length ? tasks[i + 1].start : lines.length;
  });
  const leaves = tasks.filter((t) => !tasks.some((o) => o.id.startsWith(t.id + ".")));
  assert.ok(leaves.length > 0);
  for (const t of leaves) {
    const block = lines.slice(t.start, t.end).join("\n");
    const m = /Check: `node --test (test\/[^`\s]+)`/.exec(block);
    assert.ok(m, `task ${t.id} has no Check line`);
    assert.ok(existsSync(join(root, m[1])), `task ${t.id}: ${m[1]} does not exist`);
  }
});

test("hook, agent, Power and fixture files have no .env* name", () => {
  const dirs = [".kiro/hooks", ".kiro/agents", ".kiro/settings", "power", "test"];
  for (const d of dirs) {
    for (const f of walk(join(root, d))) {
      const base = f.split(/[\\/]/).pop();
      assert.doesNotMatch(base, /^\.env/i, `${relative(root, f)} looks like an .env file`);
    }
  }
});
