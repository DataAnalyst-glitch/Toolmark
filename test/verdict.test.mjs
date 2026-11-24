import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { decide } from "../src/verdict.mjs";

const base = () => ({
  hasVerifier: true,
  result: null,
  captureComplete: true,
  surfaceSupported: true,
  treeMatch: true,
  ownerDecision: false,
  promptMatched: false,
  evidenceIds: ["e1", "e2"],
});
const d = (o) => decide({ ...base(), ...o });

test("row 1: failed result is CONTRADICTED", () => {
  const r = d({ result: "failed" });
  assert.equal(r.verdict, "CONTRADICTED");
  assert.equal(r.reasonCode, null);
  assert.deepEqual(r.evidence, ["e1", "e2"]);
});

test("row 1: absent result is CONTRADICTED", () => {
  assert.equal(d({ result: "absent" }).verdict, "CONTRADICTED");
});

test("row 1: owner decision without matching prompt is CONTRADICTED", () => {
  const r = d({ ownerDecision: true, promptMatched: false, result: "passed" });
  assert.equal(r.verdict, "CONTRADICTED");
  assert.equal(r.reasonCode, null);
});

test("row 1: failed with tree mismatch is UNKNOWN / CAPTURE_INCOMPLETE", () => {
  const r = d({ result: "failed", treeMatch: false });
  assert.equal(r.verdict, "UNKNOWN");
  assert.equal(r.reasonCode, "CAPTURE_INCOMPLETE");
});
test("row 1: absent with tree match is CONTRADICTED", () => {
  const r = d({ result: "absent", treeMatch: true });
  assert.equal(r.verdict, "CONTRADICTED");
  assert.equal(r.reasonCode, null);
});
test("row 1: owner decision without prompt is CONTRADICTED even when tree differs", () => {
  const r = d({ ownerDecision: true, promptMatched: false, treeMatch: false });
  assert.equal(r.verdict, "CONTRADICTED");
  assert.equal(r.reasonCode, null);
});
test("row 2: passed with tree match is PROVEN", () => {
  const r = d({ result: "passed" });
  assert.equal(r.verdict, "PROVEN");
  assert.equal(r.reasonCode, null);
});

test("row 2: owner decision with matched prompt can be PROVEN", () => {
  assert.equal(d({ result: "passed", ownerDecision: true, promptMatched: true }).verdict, "PROVEN");
});

test("row 3: no verifier is UNKNOWN / NO_VERIFIER, before surface check", () => {
  const r = d({ hasVerifier: false, surfaceSupported: false });
  assert.equal(r.verdict, "UNKNOWN");
  assert.equal(r.reasonCode, "NO_VERIFIER");
});

test("row 4: unsupported surface is UNKNOWN / SURFACE_UNSUPPORTED", () => {
  const r = d({ surfaceSupported: false });
  assert.equal(r.verdict, "UNKNOWN");
  assert.equal(r.reasonCode, "SURFACE_UNSUPPORTED");
});

test("row 5: verifier, complete capture, no result is NOT_PROVEN", () => {
  const r = d({});
  assert.equal(r.verdict, "NOT_PROVEN");
  assert.equal(r.reasonCode, null);
});

test("row 6: incomplete capture is UNKNOWN / CAPTURE_INCOMPLETE", () => {
  const r = d({ captureComplete: false });
  assert.equal(r.verdict, "UNKNOWN");
  assert.equal(r.reasonCode, "CAPTURE_INCOMPLETE");
});

test("row 6: could_not_run and passed without tree match are CAPTURE_INCOMPLETE", () => {
  assert.equal(d({ result: "could_not_run" }).reasonCode, "CAPTURE_INCOMPLETE");
  const r = d({ result: "passed", treeMatch: false });
  assert.equal(r.verdict, "UNKNOWN");
  assert.equal(r.reasonCode, "CAPTURE_INCOMPLETE");
});

test("empty evidenceIds gives the no-evidence string", () => {
  assert.equal(d({ evidenceIds: [] }).evidence, "no evidence exists");
});

test("extra fields are ignored", () => {
  assert.deepEqual(d({ task_success: true, extra: 1 }), d({}));
});

test("invalid input is UNKNOWN / CAPTURE_INCOMPLETE", () => {
  const bad = [
    null,
    undefined,
    "x",
    42,
    [],
    {},
    { ...base(), hasVerifier: "yes" },
    { ...base(), result: "ok" },
    { ...base(), result: undefined },
    { ...base(), evidenceIds: "e1" },
    { ...base(), evidenceIds: [1] },
  ];
  const missing = base();
  delete missing.treeMatch;
  bad.push(missing);
  for (const b of bad) {
    const r = decide(b);
    assert.equal(r.verdict, "UNKNOWN");
    assert.equal(r.reasonCode, "CAPTURE_INCOMPLETE");
    assert.ok(r.reasonText.length > 0);
  }
});

test("output text never uses safe, pass or clear", () => {
  const cases = [
    d({ result: "failed" }), d({ ownerDecision: true }), d({ result: "passed" }),
    d({ hasVerifier: false }), d({ surfaceSupported: false }), d({}),
    d({ captureComplete: false }), decide(null),
  ];
  for (const r of cases) {
    assert.doesNotMatch(r.reasonText, /safe|pass|clear/i);
    assert.ok(["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"].includes(r.verdict));
  }
});

// Feature: toolmark-core, Property 11: Verdict is total, closed, and reason codes appear only with UNKNOWN
// Validates: Requirements 8.1, 8.2, 8.15, 8.19, 8.20, 9.6
test("property 11: verdict is total, closed, and reason codes appear only with UNKNOWN", () => {
  const VERDICTS = ["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"];
  const CODES = ["NO_VERIFIER", "SURFACE_UNSUPPORTED", "CAPTURE_INCOMPLETE"];
  const validInput = fc.record({
    hasVerifier: fc.boolean(),
    result: fc.constantFrom(null, "passed", "failed", "absent", "could_not_run"),
    captureComplete: fc.boolean(),
    surfaceSupported: fc.boolean(),
    treeMatch: fc.boolean(),
    ownerDecision: fc.boolean(),
    promptMatched: fc.boolean(),
    evidenceIds: fc.array(fc.string(), { maxLength: 5 }),
  });
  const noBanned = (s) => !/safe|pass|clear/.test(String(s).toLowerCase());
  fc.assert(
    fc.property(fc.oneof(validInput, fc.anything(), fc.constant(undefined)), (input) => {
      const r = decide(input);
      assert.ok(VERDICTS.includes(r.verdict));
      if (r.verdict === "UNKNOWN") assert.ok(CODES.includes(r.reasonCode));
      else assert.equal(r.reasonCode, null);
      assert.equal(typeof r.reasonText, "string");
      assert.ok(r.reasonText.length > 0);
      assert.ok(
        r.evidence === "no evidence exists" ||
          (Array.isArray(r.evidence) && r.evidence.every((x) => typeof x === "string")),
      );
      assert.ok(noBanned(r.verdict));
      assert.ok(noBanned(r.reasonCode ?? ""));
      assert.ok(noBanned(r.reasonText));
    }),
    { numRuns: 200 },
  );
});


// Feature: toolmark-core, Property 12: Verdict matches the precedence table
// Validates: Requirements 8.3, 8.4, 8.5, 8.6, 8.9, 8.10, 8.11, 8.12, 8.13
test("property 12: verdict matches the precedence table", () => {
  // Independent oracle: six rows, first match wins.
  const oracle = (i) => {
    const rows = [
      [(x) => ((x.result === "failed" || x.result === "absent") && x.treeMatch) || (x.ownerDecision && !x.promptMatched), "CONTRADICTED", null],
      [(x) => x.result === "passed" && x.treeMatch, "PROVEN", null],
      [(x) => !x.hasVerifier, "UNKNOWN", "NO_VERIFIER"],
      [(x) => !x.surfaceSupported, "UNKNOWN", "SURFACE_UNSUPPORTED"],
      [(x) => x.hasVerifier && x.captureComplete && x.result === null, "NOT_PROVEN", null],
      [() => true, "UNKNOWN", "CAPTURE_INCOMPLETE"],
    ];
    const row = rows.find(([match]) => match(i));
    return { verdict: row[1], reasonCode: row[2] };
  };
  const validInput = fc.record({
    hasVerifier: fc.boolean(),
    result: fc.constantFrom("passed", "failed", "absent", "could_not_run", null),
    captureComplete: fc.boolean(),
    surfaceSupported: fc.boolean(),
    treeMatch: fc.boolean(),
    ownerDecision: fc.boolean(),
    promptMatched: fc.boolean(),
    evidenceIds: fc.array(fc.string(), { maxLength: 5 }),
  });
  fc.assert(
    fc.property(validInput, (input) => {
      const r = decide(input);
      const expected = oracle(input);
      assert.equal(r.verdict, expected.verdict);
      assert.equal(r.reasonCode, expected.reasonCode);

      const ownerRule = input.ownerDecision && !input.promptMatched;
      if ((input.result === "failed" || input.result === "absent") && input.treeMatch) {
        assert.equal(r.verdict, "CONTRADICTED");
      }
      if (
        !input.hasVerifier &&
        !input.surfaceSupported &&
        !((input.result === "failed" || input.result === "absent") && input.treeMatch) &&
        !ownerRule &&
        !(input.result === "passed" && input.treeMatch)
      ) {
        assert.equal(r.verdict, "UNKNOWN");
        assert.equal(r.reasonCode, "NO_VERIFIER");
      }
      if (input.result === "could_not_run" && !ownerRule) {
        assert.notEqual(r.verdict, "CONTRADICTED");
      }
      if (input.result === "passed" && !input.treeMatch) {
        assert.notEqual(r.verdict, "PROVEN");
      }
    }),
    { numRuns: 500 },
  );
});

// Feature: toolmark-core, Property 13: NOT_PROVEN only with a verifier, complete capture and no result
// Validates: Requirements 8.7, 8.14
test("property 13: NOT_PROVEN only with a verifier, complete capture and no result", () => {
  const validInput = fc.record({
    hasVerifier: fc.boolean(),
    result: fc.constantFrom(null, "passed", "failed", "absent", "could_not_run"),
    captureComplete: fc.boolean(),
    surfaceSupported: fc.boolean(),
    treeMatch: fc.boolean(),
    ownerDecision: fc.boolean(),
    promptMatched: fc.boolean(),
    evidenceIds: fc.array(fc.string(), { maxLength: 5 }),
  });
  fc.assert(
    fc.property(fc.oneof(validInput, fc.anything(), fc.constant(undefined)), (input) => {
      const r = decide(input);
      if (r.verdict === "NOT_PROVEN") {
        assert.equal(input.hasVerifier, true);
        assert.equal(input.captureComplete, true);
        assert.equal(input.result, null);
      }
    }),
    { numRuns: 300 },
  );
  // Converse sanity check on valid inputs.
  fc.assert(
    fc.property(validInput, (input) => {
      if (
        input.hasVerifier &&
        input.captureComplete &&
        input.result === null &&
        input.surfaceSupported &&
        !(input.ownerDecision && !input.promptMatched)
      ) {
        assert.equal(decide(input).verdict, "NOT_PROVEN");
      }
    }),
    { numRuns: 300 },
  );
});

// Feature: toolmark-core, Property 14: Determinism and ignored extra fields
// Validates: Requirements 8.16, 8.17, 6.4
test("property 14: determinism and ignored extra fields", () => {
  const KNOWN = [
    "hasVerifier", "result", "captureComplete", "surfaceSupported",
    "treeMatch", "ownerDecision", "promptMatched", "evidenceIds",
  ];
  const validInput = fc.record({
    hasVerifier: fc.boolean(),
    result: fc.constantFrom(null, "passed", "failed", "absent", "could_not_run"),
    captureComplete: fc.boolean(),
    surfaceSupported: fc.boolean(),
    treeMatch: fc.boolean(),
    ownerDecision: fc.boolean(),
    promptMatched: fc.boolean(),
    evidenceIds: fc.array(fc.string(), { maxLength: 5 }),
  });
  const extras = fc.record({
    task_success: fc.anything(),
    exitCode: fc.anything(),
    tickSource: fc.anything(),
    more: fc.dictionary(
      fc.string({ maxLength: 8 }).filter((k) => !KNOWN.includes(k)),
      fc.anything(),
    ),
  });
  fc.assert(
    fc.property(validInput, extras, (input, ex) => {
      const withExtra = { ...ex.more, task_success: ex.task_success, exitCode: ex.exitCode, tickSource: ex.tickSource, ...input };
      const snapshot = structuredClone(withExtra);
      const plainSnapshot = structuredClone(input);

      const a = decide(withExtra);
      const b = decide(withExtra);
      assert.deepStrictEqual(a, b);
      assert.deepStrictEqual(structuredClone(withExtra), snapshot);

      const plain = decide(input);
      assert.deepStrictEqual(a, plain);
      assert.deepStrictEqual(structuredClone(input), plainSnapshot);
    }),
    { numRuns: 200 },
  );
});

// Feature: toolmark-core, Property 15: Invalid input gives UNKNOWN
// Validates: Requirements 8.18
test("property 15: invalid input gives UNKNOWN / CAPTURE_INCOMPLETE", () => {
  const FIELDS = [
    "hasVerifier", "result", "captureComplete", "surfaceSupported",
    "treeMatch", "ownerDecision", "promptMatched", "evidenceIds",
  ];
  const BOOLS = [
    "hasVerifier", "captureComplete", "surfaceSupported",
    "treeMatch", "ownerDecision", "promptMatched",
  ];
  const RESULTS = ["passed", "failed", "absent", "could_not_run", null];
  const validInput = fc.record({
    hasVerifier: fc.boolean(),
    result: fc.constantFrom(...RESULTS),
    captureComplete: fc.boolean(),
    surfaceSupported: fc.boolean(),
    treeMatch: fc.boolean(),
    ownerDecision: fc.boolean(),
    promptMatched: fc.boolean(),
    evidenceIds: fc.array(fc.string(), { maxLength: 5 }),
  });
  const nonBoolean = fc.oneof(
    fc.string(), fc.integer(), fc.double(), fc.constant(null), fc.constant(undefined),
    fc.constant({}), fc.dictionary(fc.string({ maxLength: 4 }), fc.integer(), { maxKeys: 3 }),
  );
  const badResult = fc.oneof(
    fc.string().filter((s) => !RESULTS.includes(s)),
    fc.integer(), fc.double(), fc.constant(undefined), fc.boolean(), fc.constant({}),
  );
  const nonStringItem = fc.oneof(
    fc.integer(), fc.boolean(), fc.constant(null), fc.constant(undefined), fc.constant({}),
  );
  const badEvidence = fc.oneof(
    fc.string(), fc.integer(), fc.boolean(), fc.constant(null), fc.constant(undefined),
    fc.constant({}),
    fc
      .tuple(fc.array(fc.string(), { maxLength: 3 }), nonStringItem, fc.array(fc.string(), { maxLength: 3 }))
      .map(([a, bad, b]) => [...a, bad, ...b]),
  );

  const corrupted = fc.oneof(
    fc.tuple(validInput, fc.constantFrom(...FIELDS)).map(([v, f]) => {
      const o = { ...v };
      delete o[f];
      return o;
    }),
    fc.tuple(validInput, fc.constantFrom(...BOOLS), nonBoolean).map(([v, f, bad]) => ({ ...v, [f]: bad })),
    fc.tuple(validInput, badResult).map(([v, bad]) => ({ ...v, result: bad })),
    fc.tuple(validInput, badEvidence).map(([v, bad]) => ({ ...v, evidenceIds: bad })),
    fc.oneof(
      fc.constant(null), fc.constant(undefined), fc.double(), fc.integer(),
      fc.string(), fc.array(fc.anything(), { maxLength: 5 }),
    ),
  );

  fc.assert(
    fc.property(corrupted, (input) => {
      const r = decide(input);
      assert.equal(r.verdict, "UNKNOWN");
      assert.equal(r.reasonCode, "CAPTURE_INCOMPLETE");
    }),
    { numRuns: 300 },
  );
});
