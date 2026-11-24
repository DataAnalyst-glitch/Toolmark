import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import fc from "fast-check";
import { loadConfig, resolveVerifier, isAllowed, defaultConfigPath } from "../src/config.mjs";
import { sha256Hex } from "../src/canon.mjs";

const base = fs.mkdtempSync(path.join(os.tmpdir(), "tm-config-"));
const repo = path.join(base, "repo");
const outside = path.join(base, "cfg");
fs.mkdirSync(repo, { recursive: true });
fs.mkdirSync(outside, { recursive: true });

function good() {
  return {
    version: 1,
    timeoutSeconds: 120,
    allowlist: [["node", "--test", "test/"], ["node", "--test", "test/a.test.mjs"]],
    defaultTest: { argv: ["node", "--test", "test/"], passExitCode: 0, coveredTasks: ["1", "2"] },
    tasks: {
      "3": { type: "T-test", argv: ["node", "--test", "test/a.test.mjs"], passExitCode: 0 },
      "4": { type: "T-file", path: "src/a.mjs" },
      "5": { ownerDecision: true, promptMatch: "approve schema" },
    },
  };
}
let n = 0;
function write(obj, dir = outside) {
  const p = path.join(dir, `c${n++}.json`);
  fs.writeFileSync(p, typeof obj === "string" ? obj : JSON.stringify(obj));
  return p;
}
const load = (obj) => loadConfig(write(obj), { root: repo });
function errorsOf(mutate) {
  const c = good();
  mutate(c);
  const r = load(c);
  assert.equal(r.ok, false);
  return r.errors.join("\n");
}

test("valid config loads", () => {
  const r = load(good());
  assert.equal(r.ok, true);
  assert.equal(r.config.version, 1);
});

test("missing file and bad JSON give errors, not a throw", () => {
  assert.equal(loadConfig(path.join(outside, "nope.json"), { root: repo }).ok, false);
  const r = loadConfig(write("{not json"), { root: repo });
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 1);
});

test("validation errors", () => {
  assert.match(errorsOf((c) => (c.version = 2)), /version/);
  assert.match(errorsOf((c) => (c.timeoutSeconds = 0)), /timeoutSeconds/);
  assert.match(errorsOf((c) => (c.timeoutSeconds = 3601)), /timeoutSeconds/);
  assert.match(errorsOf((c) => (c.timeoutSeconds = 1.5)), /timeoutSeconds/);
  assert.match(errorsOf((c) => (c.allowlist[0] = ["node", ""])), /allowlist\[0\]/);
  assert.match(errorsOf((c) => (c.tasks["3"].argv = ["node", "evil.js"])), /not in the allowlist/);
  assert.match(errorsOf((c) => (c.defaultTest.argv = ["rm", "-rf"])), /defaultTest\.argv/);
  assert.match(errorsOf((c) => (c.tasks["3"].argv = "node")), /tasks\.3\.argv/);
  assert.match(errorsOf((c) => (c.defaultTest.coveredTasks = [1])), /coveredTasks/);
});

test("collects all errors", () => {
  const c = good();
  c.version = 9;
  c.timeoutSeconds = -1;
  c.defaultTest.coveredTasks = [1];
  const r = load(c);
  assert.ok(r.errors.length >= 3);
});

test("config inside repo is rejected", () => {
  const p = write(good(), repo);
  const r = loadConfig(p, { root: repo });
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /outside the repository/);
});

test("config under .kiro is rejected", () => {
  const dir = path.join(outside, ".kiro", "x");
  fs.mkdirSync(dir, { recursive: true });
  const r = loadConfig(write(good(), dir), { root: repo });
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /\.kiro/);
});

test("defaultConfigPath uses 12 hex of sha256 of absolute path", () => {
  const p = defaultConfigPath(repo);
  assert.equal(p, path.join(os.homedir(), ".toolmark", "configs", sha256Hex(path.resolve(repo)).slice(0, 12) + ".json"));
});

test("resolveVerifier examples", () => {
  const c = good();
  assert.equal(resolveVerifier(c, "3").type, "T-test");
  assert.equal(resolveVerifier(c, "4").type, "T-file");
  assert.equal(resolveVerifier(c, "1").type, "T-test");
  assert.equal(resolveVerifier(c, "9"), null);
  assert.equal(resolveVerifier(c, "5"), null);
});

// Feature: toolmark-core, Property 7: Default verifier only for covered tasks
// **Validates: Requirements 4.3**
test("Property 7: default verifier only for covered tasks", () => {
  const id = fc.string({ minLength: 1, maxLength: 4 });
  fc.assert(
    fc.property(fc.array(id, { maxLength: 6 }), fc.array(id, { maxLength: 6 }), id, (covered, explicit, taskId) => {
      const tasks = {};
      for (const e of explicit) if (e !== taskId) tasks[e] = { type: "T-file", path: "x" };
      const config = {
        allowlist: [["node", "a"]],
        defaultTest: { argv: ["node", "a"], passExitCode: 0, coveredTasks: covered },
        tasks,
      };
      const v = resolveVerifier(config, taskId);
      if (covered.includes(taskId)) {
        assert.deepEqual(v, { type: "T-test", argv: ["node", "a"], passExitCode: 0 });
      } else {
        assert.equal(v, null);
      }
    }),
    { numRuns: 200 }
  );
});

// Feature: toolmark-core, Property 8: Allowlist is exact
// **Validates: Requirements 4.5, 12.1, 12.4**
test("Property 8: allowlist is exact", () => {
  const argv = fc.array(fc.constantFrom("node", "--test", "test/", "a", "b"), { minLength: 1, maxLength: 4 });
  fc.assert(
    fc.property(fc.array(argv, { maxLength: 5 }), argv, fc.boolean(), (allowlist, candidate, pick) => {
      const arg = pick && allowlist.length ? [...allowlist[0]] : candidate;
      const expected = allowlist.some((e) => e.length === arg.length && e.every((s, i) => s === arg[i]));
      assert.equal(isAllowed({ allowlist }, arg), expected);
    }),
    { numRuns: 200 }
  );
  // prefixes and extensions of an entry are never allowed
  const cfg = { allowlist: [["node", "--test", "test/"]] };
  assert.equal(isAllowed(cfg, ["node", "--test"]), false);
  assert.equal(isAllowed(cfg, ["node", "--test", "test/", "x"]), false);
});

test("config under a folder named ..x inside the repo is rejected", () => {
  const dir = path.join(repo, "..x");
  fs.mkdirSync(dir, { recursive: true });
  const r = loadConfig(write(good(), dir), { root: repo });
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /outside the repository/);
});
test("symlink outside the repo pointing into the repo is rejected", (t) => {
  const target = path.join(repo, "linked");
  fs.mkdirSync(target, { recursive: true });
  const link = path.join(outside, "link-into-repo");
  try {
    fs.symlinkSync(target, link, "junction");
  } catch (e) {
    t.skip(`symlink not available: ${e.code ?? e.message}`);
    return;
  }
  const r = loadConfig(write(good(), link), { root: repo });
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /outside the repository/);
});
test("explicit T-test without passExitCode resolves with passExitCode 0", () => {
  const c = good();
  delete c.tasks["3"].passExitCode;
  assert.equal(resolveVerifier(c, "3").passExitCode, 0);
});
