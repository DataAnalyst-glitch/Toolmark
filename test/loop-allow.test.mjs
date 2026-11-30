import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { appendEntry, readLines } from "../src/append.mjs";
import { askApproval } from "../src/approval.mjs";
import { runAllow } from "../src/allow.mjs";
import { evaluate } from "../src/gate.mjs";
import { parseEntry, verifyChain } from "../src/ledger.mjs";
import { summarize, withPositions } from "../src/report/summary.mjs";
import { preTaskExec } from "./helpers/probe-payload.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "src");
const CLI = path.join(SRC, "cli.mjs");
const SPEC = ".kiro/specs/s1/tasks.md";

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-allow-"));
  appendEntry(dir, "claim", { claimId: "c-1-3", specPath: SPEC, taskId: "3", taskText: "Task 3" });
  appendEntry(dir, "verdict", { claimId: "c-1-3", verdict: "CONTRADICTED", reasonCode: null, reasonText: "The test failed.", evidence: ["e-c-1-3-run"] });
  appendEntry(dir, "claim", { claimId: "c-3-4", specPath: SPEC, taskId: "4", taskText: "Task 4" });
  appendEntry(dir, "verdict", { claimId: "c-3-4", verdict: "PROVEN", reasonCode: null, reasonText: "ok", evidence: ["e-c-3-4-run"] });
  return dir;
}
const cleanup = (d) => fs.rmSync(d, { recursive: true, force: true });
const ledgerBytes = (d) => fs.readFileSync(path.join(d, ".toolmark", "ledger.jsonl"));
const gate = (d) => evaluate(preTaskExec({ cwd: d, spec_name: path.join(d, ...SPEC.split("/")), task_name: "5. Next" }), d);

function run(dir, claimId, answer, isTTY = true) {
  const out = [];
  const prompts = [];
  const p = runAllow({
    root: dir,
    claimId,
    stdin: Readable.from([answer]),
    isTTY,
    write: (s) => out.push(s),
    promptWrite: (s) => prompts.push(s),
  });
  return p.then((code) => ({ code, out, prompts }));
}

test("askApproval: only a terminal YES approves; closed input and other text do not", async () => {
  const w = () => {};
  assert.equal(await askApproval({ stdin: Readable.from(["YES\n"]), isTTY: false, write: w, prompt: "p" }), false);
  assert.equal(await askApproval({ stdin: Readable.from(["YES\n"]), isTTY: true, write: w, prompt: "p" }), true);
  assert.equal(await askApproval({ stdin: Readable.from(["yes\n"]), isTTY: true, write: w, prompt: "p" }), false);
  assert.equal(await askApproval({ stdin: Readable.from([]), isTTY: true, write: w, prompt: "p" }), false);
});

test("piped YES is refused and nothing is appended", async () => {
  const dir = setup();
  try {
    const before = ledgerBytes(dir);
    const r = spawnSync(process.execPath, [CLI, "allow", "c-1-3", "--root", dir], { input: "YES\n", encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /Not approved/);
    assert.ok(ledgerBytes(dir).equals(before));
    const r2 = await run(dir, "c-1-3", "YES\n", false);
    assert.equal(r2.code, 1);
    assert.ok(ledgerBytes(dir).equals(before));
  } finally {
    cleanup(dir);
  }
});

test("injected terminal YES appends one owner_allow and the chain stays intact", async () => {
  const dir = setup();
  try {
    const n = readLines(dir).length;
    const r = await run(dir, "c-1-3", "YES\n");
    assert.equal(r.code, 0);
    assert.ok(r.out.some((l) => l.includes("c-1-3")));
    assert.ok(r.out.some((l) => l.includes("Evidence id: e-c-1-3-run")));
    assert.ok(r.out.some((l) => l.includes("The test failed.")));
    const lines = readLines(dir);
    assert.equal(lines.length, n + 1);
    assert.equal(verifyChain(lines).intact, true);
    const last = parseEntry(lines[lines.length - 1]);
    assert.equal(last.type, "owner_allow");
    assert.deepEqual(last.payload, { claimId: "c-1-3", taskId: "3", specPath: SPEC, evidenceId: "e-c-1-3-run" });
  } finally {
    cleanup(dir);
  }
});

test("a wrong answer and a missing id append nothing", async () => {
  const dir = setup();
  try {
    const before = ledgerBytes(dir);
    assert.equal((await run(dir, "c-1-3", "yes\n")).code, 1);
    assert.equal((await run(dir, undefined, "YES\n")).code, 1);
    assert.ok(ledgerBytes(dir).equals(before));
  } finally {
    cleanup(dir);
  }
});

test("unknown id and non-blocking id append nothing and exit 1", async () => {
  const dir = setup();
  try {
    const before = ledgerBytes(dir);
    for (const id of ["nope", "c-3-4", "__proto__"]) {
      const r = await run(dir, id, "YES\n");
      assert.equal(r.code, 1, id);
      assert.match(r.out.join("\n"), /Nothing was recorded/);
    }
    assert.ok(ledgerBytes(dir).equals(before));
  } finally {
    cleanup(dir);
  }
});

test("a broken chain refuses", async () => {
  const dir = setup();
  try {
    const file = path.join(dir, ".toolmark", "ledger.jsonl");
    fs.writeFileSync(file, ledgerBytes(dir).toString("utf8").replace("The test failed.", "Changed."));
    const before = ledgerBytes(dir);
    const r = await run(dir, "c-1-3", "YES\n");
    assert.equal(r.code, 1);
    assert.match(r.out.join("\n"), /chain broken at seq 2/);
    assert.ok(ledgerBytes(dir).equals(before));
  } finally {
    cleanup(dir);
  }
});

test("after allow the gate no longer blocks that claim and the report verdict is still CONTRADICTED", async () => {
  const dir = setup();
  try {
    assert.equal(gate(dir).code, 2);
    assert.equal((await run(dir, "c-1-3", "YES\n")).code, 0);
    assert.equal(gate(dir).code, 0);
    const s = summarize(withPositions(readLines(dir)));
    assert.equal(s.counts.CONTRADICTED, 1);
    assert.equal(s.items.find((i) => i.claim.claimId === "c-1-3").verdictWord, "CONTRADICTED");
    assert.equal(s.n, 1);
    // a second allow for the same claim is refused: it no longer blocks
    const before = ledgerBytes(dir);
    assert.equal((await run(dir, "c-1-3", "YES\n")).code, 1);
    assert.ok(ledgerBytes(dir).equals(before));
  } finally {
    cleanup(dir);
  }
});

test("src has no --yes or --force option", () => {
  for (const f of fs.readdirSync(SRC, { recursive: true })) {
    if (!f.endsWith(".mjs")) continue;
    if (f === "beforeafter.mjs") continue; // `git worktree remove --force` is a git argument, not an owner option
    const text = fs.readFileSync(path.join(SRC, f), "utf8");
    assert.doesNotMatch(text, /--yes|--force/, f);
  }
});
