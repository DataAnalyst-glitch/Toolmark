import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { parseTasks, printTasks } from "../src/tasks.mjs";

test("basic parse", () => {
  const t = parseTasks("# Plan\n\n- [ ] 1. First\n- [x] 2. Second\n");
  assert.deepEqual(t, [
    { id: "1", text: "First", ticked: false, optional: false, line: 3 },
    { id: "2", text: "Second", ticked: true, optional: false, line: 4 },
  ]);
});

test("nested ids", () => {
  const t = parseTasks("- [ ] 3. Parent\n  - [x] 3.1 Child\n    - [ ] 3.1.2 Grand");
  assert.deepEqual(t.map((x) => x.id), ["3", "3.1", "3.1.2"]);
  assert.equal(t[1].ticked, true);
});

test("[~] and [-] are not ticked", () => {
  const t = parseTasks("- [~] 1. A\n- [-] 2. B\n- [x] 3. C");
  assert.deepEqual(t.map((x) => x.ticked), [false, false, true]);
});

test("optional marker * after the box is parsed", () => {
  const t = parseTasks("- [ ]* 3.2 Write property test\n- [x]* 2.1 Done\n- [ ] 4. Star *");
  assert.deepEqual(t, [
    { id: "3.2", text: "Write property test", ticked: false, optional: true, line: 1 },
    { id: "2.1", text: "Done", ticked: true, optional: true, line: 2 },
    { id: "4", text: "Star *", ticked: false, optional: false, line: 3 },
  ]);
});

test("printTasks writes the optional marker back", () => {
  const tasks = [
    { id: "3.2", text: "Write property test", ticked: false, optional: true },
    { id: "2.1", text: "Done", ticked: true, optional: true },
  ];
  assert.equal(printTasks(tasks), "  - [ ]* 3.2 Write property test\n  - [x]* 2.1 Done");
  assert.deepEqual(parseTasks(printTasks(tasks)).map(({ line, ...r }) => r), tasks);
});

test("non-task lines are ignored", () => {
  const t = parseTasks("intro\n- bullet\n- [x] no id\n  - detail\n- [x] 1. Real\n");
  assert.deepEqual(t.map((x) => x.id), ["1"]);
});

test("empty and no-task text give []", () => {
  assert.deepEqual(parseTasks(""), []);
  assert.deepEqual(parseTasks("just text\n- [x] nothing"), []);
});

test("CRLF line endings", () => {
  const t = parseTasks("- [x] 1. A\r\n  - [ ] 1.1 B\r\n");
  assert.deepEqual(t, [
    { id: "1", text: "A", ticked: true, optional: false, line: 1 },
    { id: "1.1", text: "B", ticked: false, optional: false, line: 2 },
  ]);
});

test("printTasks indents by id depth and round-trips", () => {
  const tasks = [
    { id: "1", text: "A", ticked: true, optional: false, line: 1 },
    { id: "1.2", text: "B", ticked: false, optional: false, line: 2 },
  ];
  const out = printTasks(tasks);
  assert.equal(out, "- [x] 1 A\n  - [ ] 1.2 B");
  const back = parseTasks(out).map(({ line, ...r }) => r);
  assert.deepEqual(back, tasks.map(({ line, ...r }) => r));
});

test("200-task parse under 2 seconds", () => {
  const lines = [];
  for (let i = 1; i <= 200; i++) lines.push(`- [${i % 2 ? "x" : " "}] ${i}. Task ${i}`);
  const start = Date.now();
  const t = parseTasks(lines.join("\n"));
  assert.equal(t.length, 200);
  assert.ok(Date.now() - start < 2000);
});

// Feature: toolmark-core, Property 1: Task list round trip
// **Validates: Requirements 3.11**
test("Property 1: parseTasks(printTasks(list)) equals list, ignoring line", () => {
  const idArb = fc
    .array(fc.integer({ min: 0, max: 99 }), { minLength: 1, maxLength: 3 })
    .map((n) => n.join("."));
  const textArb = fc
    .string({ unit: fc.integer({ min: 0x20, max: 0x7e }).map((c) => String.fromCharCode(c)), minLength: 1, maxLength: 40 })
    .filter((s) => s.length > 0 && s === s.trim());
  const taskArb = fc
    .record({ id: idArb, text: textArb, ticked: fc.boolean(), optional: fc.boolean() })
    .map((r) => ({ ...r })); // plain prototype for deepEqual
  fc.assert(
    fc.property(fc.array(taskArb, { maxLength: 20 }), (list) => {
      const back = parseTasks(printTasks(list)).map(({ line, ...rest }) => rest);
      assert.deepEqual(back, list);
    }),
    { numRuns: 200 },
  );
});
