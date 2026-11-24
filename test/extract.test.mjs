import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { diffTicks, buildClaim } from "../src/extract.mjs";

const mk = (n, ticked) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), text: `task ${i + 1}`, ticked: ticked(i) }));
const ctx = (over = {}) => ({
  time: "2026-11-25T10:00:00.000Z", baselineSha: "abc123", seqAtTick: 7, specPath: ".kiro/specs/x/tasks.md",
  tickSource: "task_update_hook", ...over,
});

test("five ticks give five Claims", () => {
  const ticks = diffTicks(mk(5, () => false), mk(5, () => true));
  assert.equal(ticks.length, 5);
  const claims = ticks.map((t, i) => buildClaim(t, ctx({ seqAtTick: 10 + i })));
  assert.deepEqual(claims.map((c) => c.claimId), ["c-10-1", "c-11-2", "c-12-3", "c-13-4", "c-14-5"]);
  assert.equal(new Set(claims.map((c) => c.claimId)).size, 5);
});

test("already ticked, still unticked and unseen tasks are not ticks", () => {
  const before = [{ id: "1", ticked: true }, { id: "2", ticked: false }];
  const after = [{ id: "1", ticked: true }, { id: "2", ticked: false }, { id: "3", ticked: true }];
  assert.deepEqual(diffTicks(before, after), []);
});

test("duplicate ids in after yield one tick", () => {
  const before = [{ id: "1", ticked: false }];
  const after = [{ id: "1", ticked: true }, { id: "1", ticked: true }];
  assert.equal(diffTicks(before, after).length, 1);
});

test("one Claim records a tick from two sources", () => {
  const c = buildClaim({ id: "2", text: "t" }, ctx({ sources: ["task_update_hook", "post_task_exec_hook", "task_update_hook"] }));
  assert.deepEqual(c.sources, ["task_update_hook", "post_task_exec_hook"]);
  assert.equal(c.tickSource, "task_update_hook");
});

test("single tickSource becomes sources[0]", () => {
  const c = buildClaim({ id: "2", text: "t" }, ctx({ tickSource: "tasks_md_diff" }));
  assert.deepEqual(c.sources, ["tasks_md_diff"]);
  assert.equal(c.tickSource, "tasks_md_diff");
});

test("re-tick after untick gets a new id", () => {
  const off = [{ id: "3", text: "t", ticked: false }];
  const on = [{ id: "3", text: "t", ticked: true }];
  const first = diffTicks(off, on);
  const again = diffTicks(off, on);
  assert.equal(first.length, 1);
  assert.equal(again.length, 1);
  const a = buildClaim(first[0], ctx({ seqAtTick: 5 }));
  const b = buildClaim(again[0], ctx({ seqAtTick: 12 }));
  assert.notEqual(a.claimId, b.claimId);
});

test("200-task diff finishes under 2 seconds", () => {
  const t0 = Date.now();
  const ticks = diffTicks(mk(200, () => false), mk(200, () => true));
  assert.equal(ticks.length, 200);
  assert.ok(Date.now() - t0 < 2000);
});

test("Claim has all design fields", () => {
  const c = buildClaim({ id: "1.2", text: "do it" }, ctx());
  assert.deepEqual(Object.keys(c).sort(), [
    "baselineSha", "claimId", "seqAtTick", "sources", "specPath", "surface", "surfaceBasis",
    "taskId", "taskText", "tickSource", "time",
  ]);
  assert.equal(c.taskId, "1.2");
  assert.equal(c.baselineSha, "abc123");
});

test("surface: sub-agent only from an event field, observed", () => {
  const c = buildClaim({ id: "1", text: "t" }, ctx({ event: { sub_agent_id: "a1" }, envNames: ["KIRO_SESSION_ID"] }));
  assert.equal(c.surface, "sub-agent");
  assert.equal(c.surfaceBasis, "observed");
});

test("surface: IDE from KIRO_SESSION_ID, inferred", () => {
  const c = buildClaim({ id: "1", text: "t" }, ctx({ event: {}, envNames: ["PATH", "KIRO_SESSION_ID"] }));
  assert.equal(c.surface, "IDE");
  assert.equal(c.surfaceBasis, "inferred");
});

test("surface: CLI from KIRO_CHAT_CLI_BIN or KIRO_VERSION, even with KIRO_SESSION_ID, inferred", () => {
  for (const envNames of [["KIRO_CHAT_CLI_BIN"], ["KIRO_VERSION", "PATH"], ["KIRO_SESSION_ID", "KIRO_VERSION"]]) {
    const c = buildClaim({ id: "1", text: "t" }, ctx({ envNames }));
    assert.equal(c.surface, "CLI");
    assert.equal(c.surfaceBasis, "inferred");
  }
});

test("surface: unknown otherwise", () => {
  for (const envNames of [undefined, [], ["PATH"], ["KIRO_A"]]) {
    const c = buildClaim({ id: "1", text: "t" }, ctx({ envNames }));
    assert.equal(c.surface, "unknown");
    assert.equal(c.surfaceBasis, "inferred");
  }
});

// Feature: toolmark-core, Property 2: Ticks equal unticked-to-ticked transitions
// **Validates: Requirements 3.1, 3.5, 3.7**
test("Property 2: diffTicks returns exactly the unticked-to-ticked tasks, once each", () => {
  const listPair = fc
    .uniqueArray(fc.stringMatching(/^[0-9]{1,2}(\.[0-9]{1,2})?$/), { minLength: 0, maxLength: 30 })
    .chain((ids) =>
      fc.record({
        ids: fc.constant(ids),
        texts: fc.array(fc.string({ maxLength: 20 }), { minLength: ids.length, maxLength: ids.length }),
        beforeFlags: fc.array(fc.boolean(), { minLength: ids.length, maxLength: ids.length }),
        afterFlags: fc.array(fc.boolean(), { minLength: ids.length, maxLength: ids.length }),
        seqs: fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: ids.length, maxLength: ids.length }),
        seqs2: fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: ids.length, maxLength: ids.length }),
      }),
    );

  fc.assert(
    fc.property(listPair, ({ ids, texts, beforeFlags, afterFlags, seqs, seqs2 }) => {
      const before = ids.map((id, i) => ({ id, text: texts[i], ticked: beforeFlags[i] }));
      const after = ids.map((id, i) => ({ id, text: texts[i], ticked: afterFlags[i] }));
      const expected = ids.filter((_, i) => !beforeFlags[i] && afterFlags[i]);

      const ticks = diffTicks(before, after);
      // exactly the unticked -> ticked tasks, once each
      assert.deepEqual(ticks.map((t) => t.id), expected);
      assert.equal(new Set(ticks.map((t) => t.id)).size, ticks.length);

      // ticked -> unticked is never a tick
      assert.deepEqual(diffTicks(after, before).map((t) => t.id), ids.filter((_, i) => beforeFlags[i] && !afterFlags[i]));

      // re-tick (same transition seen again): new claimId iff seqAtTick differs (Req 3.7)
      for (const t of ticks) {
        const i = ids.indexOf(t.id);
        const a = buildClaim(t, ctx({ seqAtTick: seqs[i] }));
        const b = buildClaim(t, ctx({ seqAtTick: seqs2[i] }));
        assert.equal(a.claimId === b.claimId, seqs[i] === seqs2[i]);
      }
    }),
    { numRuns: 200 },
  );
});

const probeEnvSets = (name) =>
  readFileSync(new URL(`../docs/probes/${name}.events.jsonl`, import.meta.url), "utf8")
    .split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l).env_names).filter(Array.isArray);
for (const [cell, expected] of [
  ["cell1-ide-sandbox-off", "IDE"], ["cell6-ide-spec-tasks", "IDE"],
  ["cell3-cli-tui-sandbox-off", "CLI"], ["cell5-cli-sandbox-on", "CLI"],
]) {
  test(`surface from recorded env_names: ${cell} is ${expected}`, () => {
    const sets = probeEnvSets(cell);
    assert.ok(sets.length > 0);
    for (const envNames of sets) {
      const c = buildClaim({ id: "1", text: "t" }, ctx({ envNames }));
      assert.equal(c.surface, expected);
      assert.equal(c.surfaceBasis, "inferred");
    }
  });
}