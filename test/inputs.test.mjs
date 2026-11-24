import test from "node:test";
import assert from "node:assert/strict";
import { captureComplete, treeMatch, buildInput } from "../src/inputs.mjs";

const claim = {
  claimId: "c-5-1",
  taskId: "1",
  time: "2026-11-24T10:00:00.000Z",
  surface: "IDE",
  sources: ["task_update_hook"],
  seqAtTick: 5,
};
const snap = (seq, fingerprint) => ({ seq, type: "tree_snapshot", payload: { fingerprint } });
const good = [snap(7, "fp1")];

test("captureComplete true when all conditions hold", () => {
  assert.equal(captureComplete(claim, good, []), true);
});

test("captureComplete false for diff-only tick", () => {
  assert.equal(captureComplete({ ...claim, sources: ["tasks_md_diff"] }, good, []), false);
});

test("captureComplete true when a claim_source adds a hook source", () => {
  const c = { ...claim, sources: ["tasks_md_diff"] };
  const e = [...good, { seq: 6, type: "claim_source", payload: { claimId: "c-5-1", source: "post_task_exec_hook" } }];
  assert.equal(captureComplete(c, e, []), true);
});

test("captureComplete false without later tree_snapshot", () => {
  assert.equal(captureComplete(claim, [snap(5, "fp1")], []), false);
});

test("captureComplete false with capture_error at or after tick", () => {
  const e = [...good, { seq: 6, type: "capture_error", payload: {} }];
  assert.equal(captureComplete(claim, e, []), false);
});

test("captureComplete false with gap record at or after claim time", () => {
  assert.equal(captureComplete(claim, good, [{ ts: "2026-11-24T10:00:01.000Z" }]), false);
  assert.equal(captureComplete(claim, good, [{ ts: "2026-11-24T09:59:59.000Z" }]), true);
});

test("five ticks, one Stop snapshot, unchanged tree: all match", () => {
  const entries = [snap(20, "fpA")];
  for (let i = 1; i <= 5; i++) {
    assert.equal(treeMatch({ ...claim, seqAtTick: i * 3 }, entries, "fpA"), true);
  }
});

test("treeMatch false with no snapshot after tick", () => {
  assert.equal(treeMatch(claim, [snap(4, "fp1")], "fp1"), false);
});

test("treeMatch false when tree changed after snapshot", () => {
  assert.equal(treeMatch(claim, good, "fp2"), false);
});

test("treeMatch false for null fingerprints", () => {
  assert.equal(treeMatch(claim, good, null), false);
  assert.equal(treeMatch(claim, [snap(7, null)], null), false);
  assert.equal(treeMatch(claim, [snap(7, null)], "fp1"), false);
});

test("treeMatch uses the most recent snapshot", () => {
  assert.equal(treeMatch(claim, [snap(7, "old"), snap(9, "fp1")], "fp1"), true);
  assert.equal(treeMatch(claim, [snap(7, "fp1"), snap(9, "new")], "fp1"), false);
});

const prompt = (seq, text) => ({
  seq,
  type: "hook_event",
  payload: { hook_event_name: "UserPromptSubmit", prompt: text },
});

test("buildInput ownerDecision with matching prompt before tick", () => {
  const input = buildInput(claim, {
    verifier: { ownerDecision: true },
    result: null,
    entries: [prompt(2, "OK, Approve Schema now"), ...good],
    gaps: [],
    currentFp: "fp1",
    ownerDecision: { promptMatch: "approve schema" },
    evidenceIds: ["e1"],
  });
  assert.equal(input.ownerDecision, true);
  assert.equal(input.promptMatched, true);
  assert.equal(input.hasVerifier, true);
  assert.equal(input.captureComplete, true);
  assert.equal(input.treeMatch, true);
  assert.equal(input.surfaceSupported, true);
  assert.deepEqual(input.evidenceIds, ["e1"]);
});

test("buildInput ownerDecision without matching prompt (or prompt after tick)", () => {
  const base = { verifier: {}, result: null, gaps: [], currentFp: "fp1", ownerDecision: { promptMatch: "approve schema" } };
  assert.equal(buildInput(claim, { ...base, entries: [prompt(2, "hello"), ...good] }).promptMatched, false);
  assert.equal(buildInput(claim, { ...base, entries: [prompt(6, "approve schema"), ...good] }).promptMatched, false);
});

test("buildInput surface and no-verifier handling", () => {
  const i = buildInput({ ...claim, surface: "unknown" }, { verifier: null, result: null, entries: [], gaps: [], currentFp: null });
  assert.equal(i.surfaceSupported, false);
  assert.equal(i.hasVerifier, false);
  assert.equal(i.ownerDecision, false);
  assert.equal(i.promptMatched, false);
  assert.equal(buildInput({ ...claim, surface: "CLI" }, { entries: [], gaps: [] }).surfaceSupported, true);
  assert.equal(buildInput({ ...claim, surface: "sub-agent" }, { entries: [], gaps: [] }).surfaceSupported, true);
});
