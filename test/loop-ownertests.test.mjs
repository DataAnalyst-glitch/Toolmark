import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { compileGlob, matchesAny, literalPrefix, testHeld } from "../src/ownertests.mjs";
import { loadConfig, configTargetProblem } from "../src/config.mjs";

test("glob: ** crosses slashes, * does not, literal matches only itself", () => {
  assert.ok(matchesAny("test/a/b.test.mjs", ["test/**"]));
  assert.ok(matchesAny("test/a.test.mjs", ["test/*.test.mjs"]));
  assert.ok(!matchesAny("test/sub/a.test.mjs", ["test/*.test.mjs"]));
  assert.ok(matchesAny("test/x.mjs", ["test/x.mjs"]));
  assert.ok(!matchesAny("test/xamjs", ["test/x.mjs"]), "dot is literal");
});

test("glob: case follows win flag, backslashes read as slashes", () => {
  assert.ok(compileGlob("Test/**", true).test("test/a.mjs"));
  assert.ok(!compileGlob("Test/**", false).test("test/a.mjs"));
  assert.ok(matchesAny("test\\a.mjs", ["test/**"]));
  assert.ok(matchesAny("./test/a.mjs", ["test/**"]));
});

test("literalPrefix stops at the first wildcard", () => {
  assert.equal(literalPrefix("test/**"), "test/");
  assert.equal(literalPrefix("a\\b\\*.mjs"), "a/b/");
  assert.equal(literalPrefix("a/b.mjs"), "a/b.mjs");
  assert.equal(literalPrefix("**/x"), "");
});

test("testHeld: no ownerTests, no path argument", () => {
  assert.equal(testHeld(["node", "--test", "test/a.test.mjs"], []), "agent-writable");
  assert.equal(testHeld(["node", "--test", "test/a.test.mjs"], undefined), "agent-writable");
  assert.equal(testHeld(["node", "--test"], ["test/**"]), "agent-writable");
});

test("testHeld: one covered file, a mix, a directory argument", () => {
  const g = ["test/owner/**"];
  assert.equal(testHeld(["node", "--test", "test/owner/a.test.mjs"], g), "owner-held");
  assert.equal(testHeld(["node", "--test", "test/owner/a.test.mjs", "test/b.test.mjs"], g), "agent-writable");
  assert.equal(testHeld(["node", "--test", "test/owner/"], g), "owner-held");
  assert.equal(testHeld(["node", "--test", "test/"], g), "agent-writable");
  assert.equal(testHeld(["node", "--test", "test/owner/"], ["test/owner/*.mjs"]), "agent-writable");
});

function tmpRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "tm-ot-"));
}
function writeCfg(dir, extra) {
  const file = path.join(dir, "cfg.json");
  fs.writeFileSync(file, JSON.stringify({ version: 1, timeoutSeconds: 10, allowlist: [], ...extra }));
  return file;
}

test("config: valid and missing ownerTests load; invalid values name the field", () => {
  const root = tmpRoot();
  const out = tmpRoot();
  try {
    assert.ok(loadConfig(writeCfg(out, {}), { root }).ok);
    assert.ok(loadConfig(writeCfg(out, { ownerTests: ["test/owner/**"] }), { root }).ok);
    for (const bad of [["/abs"], ["\\abs"], ["C:/x"], ["a/../b"], [""], [1], "x"]) {
      const r = loadConfig(writeCfg(out, { ownerTests: bad }), { root });
      assert.equal(r.ok, false, JSON.stringify(bad));
      assert.ok(r.errors.some((e) => e.includes("ownerTests")), JSON.stringify(bad));
    }
    const r = loadConfig(writeCfg(out, { ownerTests: ["ok", "../x"] }), { root });
    assert.ok(r.errors.some((e) => e.includes("ownerTests[1]")));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test("configTargetProblem: inside, under .kiro, and a valid outside path", () => {
  const root = tmpRoot();
  const out = tmpRoot();
  try {
    assert.ok(configTargetProblem(root, path.join(root, "cfg.json")));
    assert.ok(configTargetProblem(root, path.join(out, ".kiro", "cfg.json")));
    assert.equal(configTargetProblem(root, path.join(out, "cfg.json")), null);
    assert.ok(configTargetProblem(root, ""));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  }
});
