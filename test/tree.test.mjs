import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { headSha, changedSince, fingerprint } from "../src/tree.mjs";

function git(cwd, ...args) {
  const r = spawnSync("git", args, { cwd, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

function put(root, rel, text) {
  const p = join(root, rel);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, text);
}

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), "toolmark-tree-"));
  git(root, "init", "-q");
  git(root, "config", "user.name", "Test");
  git(root, "config", "user.email", "test@example.com");
  git(root, "config", "commit.gpgsign", "false");
  put(root, "a.txt", "a1\n");
  put(root, "b.txt", "b1\n");
  put(root, "c.txt", "c1\n");
  put(root, ".kiro/specs/x/tasks.md", "- [ ] 1 one\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  return root;
}

test("headSha returns a 40+ hex sha", () => {
  const root = makeRepo();
  try {
    assert.match(headSha(root), /^[0-9a-f]{40,64}$/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("changedSince reports modified, deleted, added (staged) and untracked", () => {
  const root = makeRepo();
  try {
    const sha = headSha(root);
    put(root, "a.txt", "a2\n");
    rmSync(join(root, "b.txt"));
    put(root, "new.txt", "n\n");
    git(root, "add", "new.txt");
    put(root, "dir/untracked.txt", "u\n");
    const cs = changedSince(root, sha);
    const byPath = Object.fromEntries(cs.tracked.map((t) => [t.path, t.status]));
    assert.equal(byPath["a.txt"], "M");
    assert.equal(byPath["b.txt"], "D");
    assert.equal(byPath["new.txt"], "A");
    assert.deepEqual(cs.untracked, ["dir/untracked.txt"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("fingerprint is stable and changes on modify, delete, and new untracked file", () => {
  const root = makeRepo();
  try {
    const f0 = fingerprint(root);
    assert.match(f0, /^[0-9a-f]{64}$/);
    assert.equal(fingerprint(root), f0);

    put(root, "a.txt", "a2\n");
    const f1 = fingerprint(root);
    assert.notEqual(f1, f0);

    rmSync(join(root, "c.txt"));
    const f2 = fingerprint(root);
    assert.notEqual(f2, f1);

    put(root, "untracked.txt", "u\n");
    const f3 = fingerprint(root);
    assert.notEqual(f3, f2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("fingerprint ignores .toolmark/ and tasks.md under .kiro/specs", () => {
  const root = makeRepo();
  try {
    const f0 = fingerprint(root);
    put(root, ".toolmark/ledger.jsonl", "{}\n");
    put(root, ".kiro/specs/x/tasks.md", "- [x] 1 one\n");
    put(root, ".kiro/specs/y/tasks.md", "- [x] 1 new spec\n");
    assert.equal(fingerprint(root), f0);
    put(root, ".kiro/specs/x/design.md", "d\n");
    assert.notEqual(fingerprint(root), f0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("bad sha and non-repo give null", () => {
  const root = makeRepo();
  const plain = mkdtempSync(join(tmpdir(), "toolmark-nogit-"));
  try {
    assert.equal(changedSince(root, "deadbeef".repeat(5)), null);
    assert.equal(changedSince(root, "--bad"), null);
    assert.equal(headSha(plain), null);
    assert.equal(changedSince(plain, "HEAD"), null);
    assert.equal(fingerprint(plain), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(plain, { recursive: true, force: true });
  }
});

test("fingerprint: commit with no content change keeps it", () => {
  const root = makeRepo();
  try {
    put(root, "a.txt", "a2\n");
    const f0 = fingerprint(root);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "same content");
    assert.equal(fingerprint(root), f0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("fingerprint: tasks.meta.json changes (untracked or tracked) are ignored", () => {
  const root = makeRepo();
  try {
    const f0 = fingerprint(root);
    put(root, ".kiro/specs/x/tasks.meta.json", '{"a":1}\n');
    assert.equal(fingerprint(root), f0);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "meta");
    put(root, ".kiro/specs/x/tasks.meta.json", '{"a":2}\n');
    assert.equal(fingerprint(root), f0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("fingerprint: tracked content change differs", () => {
  const root = makeRepo();
  try {
    const f0 = fingerprint(root);
    put(root, "b.txt", "b2\n");
    assert.notEqual(fingerprint(root), f0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("fingerprint: new untracked file differs", () => {
  const root = makeRepo();
  try {
    const f0 = fingerprint(root);
    put(root, "new.txt", "n\n");
    assert.notEqual(fingerprint(root), f0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
