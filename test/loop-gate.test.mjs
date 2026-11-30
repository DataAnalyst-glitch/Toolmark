import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { appendEntry } from "../src/append.mjs";
import { evaluate } from "../src/gate.mjs";
import { blockingClaims, taskIdOf } from "../src/gate-rule.mjs";
import { preTaskExec } from "./helpers/probe-payload.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GATE = path.join(HERE, "..", "src", "gate.mjs");
const SPEC_REL = ".kiro/specs/s1/tasks.md";

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "tm-gate-"));
}
const cleanup = (d) => fs.rmSync(d, { recursive: true, force: true });
const spec = (dir, rel = SPEC_REL) => path.join(dir, ...rel.split("/"));
const payload = (dir, task_name, rel = SPEC_REL) => preTaskExec({ cwd: dir, spec_name: spec(dir, rel), task_name });

const claim = (dir, claimId, taskId, specPath = SPEC_REL) => appendEntry(dir, "claim", { claimId, specPath, taskId, taskText: `Task ${taskId}` });
const verdict = (dir, claimId, word, evidence = [`e-${claimId}-run`]) => appendEntry(dir, "verdict", { claimId, verdict: word, reasonCode: null, reasonText: "t", evidence });
const allow = (dir, claimId, taskId) => appendEntry(dir, "owner_allow", { claimId, taskId, specPath: SPEC_REL, evidenceId: `e-${claimId}-run` });

const blocked = (r) => r.code === 2;

function startGate(input, cwd) {
  return spawnSync(process.execPath, [GATE], { input, cwd, encoding: "utf8" });
}

test("CONTRADICTED blocks with the exact line", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED", ["e-c-1-3-run"]);
    const r = evaluate(payload(dir, "4. Next task"), dir);
    assert.equal(r.code, 2);
    assert.equal(
      r.line,
      "Toolmark: task 3 claim c-1-3 is CONTRADICTED (evidence e-c-1-3-run). Owner: fix it and run verify, or run allow. The blocked task stays [~] (in progress).",
    );
  } finally {
    cleanup(dir);
  }
});

test("a later PROVEN claim of the same task unblocks", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    assert.ok(blocked(evaluate(payload(dir, "4. Next"), dir)));
    claim(dir, "c-3-3", "3");
    verdict(dir, "c-3-3", "PROVEN");
    assert.equal(evaluate(payload(dir, "4. Next"), dir).code, 0);
  } finally {
    cleanup(dir);
  }
});

test("a later claim with no verdict still blocks", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    claim(dir, "c-3-3", "3");
    assert.equal(evaluate(payload(dir, "4. Next"), dir).code, 2);
  } finally {
    cleanup(dir);
  }
});

test("an owner_allow unblocks", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    assert.equal(evaluate(payload(dir, "4. Next"), dir).code, 2);
    allow(dir, "c-1-3", "3");
    assert.equal(evaluate(payload(dir, "4. Next"), dir).code, 0);
  } finally {
    cleanup(dir);
  }
});

test("UNKNOWN and NOT_PROVEN do not block", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-1", "1");
    verdict(dir, "c-1-1", "UNKNOWN");
    claim(dir, "c-3-2", "2");
    verdict(dir, "c-3-2", "NOT_PROVEN");
    assert.equal(evaluate(payload(dir, "3. Next"), dir).code, 0);
  } finally {
    cleanup(dir);
  }
});

test("another spec does not block", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3", ".kiro/specs/other/tasks.md");
    verdict(dir, "c-1-3", "CONTRADICTED");
    assert.equal(evaluate(payload(dir, "4. Next"), dir).code, 0);
    assert.equal(evaluate(payload(dir, "4. Next", ".kiro/specs/other/tasks.md"), dir).code, 2);
  } finally {
    cleanup(dir);
  }
});

test("the same task id starting passes, another id blocks, a sub-task of another id blocks", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    assert.equal(evaluate(payload(dir, "3. Same task again"), dir).code, 0);
    assert.equal(evaluate(payload(dir, "3 Same task again"), dir).code, 0);
    assert.equal(evaluate(payload(dir, "4. Another"), dir).code, 2);
    assert.equal(evaluate(payload(dir, "3.1 Sub-task"), dir).code, 2);
  } finally {
    cleanup(dir);
  }
});

test("an unparseable task_name blocks", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    for (const name of ["Create probe file", "", "x3. Task", undefined]) {
      assert.equal(evaluate(payload(dir, name), dir).code, 2, String(name));
    }
  } finally {
    cleanup(dir);
  }
});

test("the (1 more) suffix and the lowest sequence number first", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-2", "2");
    verdict(dir, "c-1-2", "CONTRADICTED");
    claim(dir, "c-3-3", "3");
    verdict(dir, "c-3-3", "CONTRADICTED");
    const r = evaluate(payload(dir, "4. Next"), dir);
    assert.match(r.line, /^Toolmark: task 2 claim c-1-2 is CONTRADICTED /);
    assert.ok(r.line.endsWith("(in progress). (1 more)"));
    claim(dir, "c-5-4", "4");
    verdict(dir, "c-5-4", "CONTRADICTED");
    assert.ok(evaluate(payload(dir, "5. Next"), dir).line.endsWith("(2 more)"));
  } finally {
    cleanup(dir);
  }
});

test("evidence is none when the verdict has no evidence ids", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    appendEntry(dir, "verdict", { claimId: "c-1-3", verdict: "CONTRADICTED", reasonCode: null, reasonText: "t", evidence: "no evidence exists" });
    assert.match(evaluate(payload(dir, "4. Next"), dir).line, /\(evidence none\)/);
  } finally {
    cleanup(dir);
  }
});

test("missing and tampered Ledgers do not block and say so", () => {
  const dir = tmp();
  try {
    let r = evaluate(payload(dir, "4. Next"), dir);
    assert.equal(r.code, 0);
    assert.match(r.line, /ledger not found; not blocking\.$/);
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    const file = path.join(dir, ".toolmark", "ledger.jsonl");
    const good = fs.readFileSync(file, "utf8");
    fs.writeFileSync(file, good.replace('"CONTRADICTED"', '"PROVEN"'));
    r = evaluate(payload(dir, "4. Next"), dir);
    assert.equal(r.code, 0);
    assert.match(r.line, /chain broken at seq 2; not blocking\.$/);
    fs.writeFileSync(file, good + "not json\n");
    r = evaluate(payload(dir, "4. Next"), dir);
    assert.equal(r.code, 0);
    assert.match(r.line, /unparseable ledger line; not blocking\.$/);
  } finally {
    cleanup(dir);
  }
});

test("real process starts: exit codes, empty stdout, stderr text, Ledger bytes unchanged", () => {
  const dir = tmp();
  try {
    const file = path.join(dir, ".toolmark", "ledger.jsonl");
    const input = JSON.stringify(payload(dir, "4. Next"));
    let r = startGate(input, dir);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, "");
    assert.match(r.stderr, /ledger not found; not blocking\./);
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    const before = fs.readFileSync(file);
    const files = fs.readdirSync(dir, { recursive: true }).sort();
    r = startGate(input, dir);
    assert.equal(r.status, 2);
    assert.equal(r.stdout, "");
    assert.match(r.stderr, /^Toolmark: task 3 claim c-1-3 is CONTRADICTED /);
    assert.ok(fs.readFileSync(file).equals(before));
    assert.deepEqual(fs.readdirSync(dir, { recursive: true }).sort(), files);
    for (const bad of ["", "not json", "[]", "{}", JSON.stringify({ spec_name: 5 })]) {
      r = startGate(bad, dir);
      assert.equal(r.status, 0, JSON.stringify(bad));
      assert.equal(r.stdout, "");
      assert.match(r.stderr, /not blocking\./);
    }
  } finally {
    cleanup(dir);
  }
});

test("20 real process starts have a median under 200 ms", () => {
  const dir = tmp();
  try {
    claim(dir, "c-1-3", "3");
    verdict(dir, "c-1-3", "CONTRADICTED");
    const input = JSON.stringify(payload(dir, "4. Next"));
    assert.equal(startGate(input, dir).status, 2); // warm-up start, not counted
    const times = [];
    for (let i = 0; i < 20; i++) {
      const t = process.hrtime.bigint();
      const r = startGate(input, dir);
      times.push(Number(process.hrtime.bigint() - t) / 1e6);
      assert.equal(r.status, 2);
    }
    times.sort((a, b) => a - b);
    const median = (times[9] + times[10]) / 2;
    assert.ok(median < 200, `median ${median.toFixed(0)} ms`);
  } finally {
    cleanup(dir);
  }
});

test("taskIdOf reads the leading task id", () => {
  assert.equal(taskIdOf("1. Create probe file A"), "1");
  assert.equal(taskIdOf("1.2 text"), "1.2");
  assert.equal(taskIdOf("1.2. text"), "1.2");
  assert.equal(taskIdOf("12"), "12");
  assert.equal(taskIdOf("1x"), null);
  assert.equal(taskIdOf("x1"), null);
  assert.equal(taskIdOf(undefined), null);
});

// ---- property ----

const WORDS = ["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"];
const op = fc.oneof(
  fc.record({ k: fc.constant("claim"), task: fc.constantFrom("1", "2", "3"), spec: fc.constantFrom("a", "b") }),
  fc.record({ k: fc.constant("verdict"), pick: fc.nat(30), word: fc.constantFrom(...WORDS) }),
  fc.record({ k: fc.constant("allow"), pick: fc.nat(30) }),
);

test("Feature: toolmark-loop, Property 4: blocking rule equals an independent oracle", () => {
  // **Validates: Requirements 6.3, 6.4**
  fc.assert(
    fc.property(fc.array(op, { maxLength: 25 }), fc.constantFrom(null, "1", "2", "3"), fc.constantFrom(null, "a", "b"), (ops, start, only) => {
      const entries = [];
      const claims = []; // oracle state: {id, task, spec, word|null, allowed}
      let seq = 0;
      for (const o of ops) {
        seq++;
        if (o.k === "claim") {
          const id = `c-${seq}`;
          entries.push({ seq, type: "claim", payload: { claimId: id, taskId: o.task, specPath: o.spec } });
          claims.push({ id, task: o.task, spec: o.spec, word: null, allowed: false });
        } else if (claims.length === 0) {
          seq--;
        } else {
          const target = claims[o.pick % claims.length];
          if (o.k === "verdict") {
            entries.push({ seq, type: "verdict", payload: { claimId: target.id, verdict: o.word } });
            target.word = o.word;
          } else {
            entries.push({ seq, type: "owner_allow", payload: { claimId: target.id } });
            target.allowed = true;
          }
        }
      }
      const expected = [];
      claims.forEach((c, i) => {
        if (only !== null && c.spec !== only) return;
        if (c.word !== "CONTRADICTED" || c.allowed) return;
        if (start !== null && c.task === start) return;
        const cured = claims.slice(i + 1).some((d) => d.spec === c.spec && d.task === c.task && d.word !== null && d.word !== "CONTRADICTED");
        if (!cured) expected.push(c.id);
      });
      const got = blockingClaims(entries, only, start).map((e) => e.payload.claimId);
      assert.deepEqual(got, expected);
    }),
    { numRuns: 200 },
  );
});
