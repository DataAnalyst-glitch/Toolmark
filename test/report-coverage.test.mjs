import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  SURFACES,
  STATUSES,
  loadCoverageData,
  validateCoverageData,
  buildCoverage,
  CoverageDataError,
} from "../src/report/coverage.mjs";
import { withPositions, summarize } from "../src/report/summary.mjs";
import { T, FORBIDDEN_WORDS } from "../src/report/text.mjs";
import { buildLines, SPECS } from "./report-arbitraries.mjs";

const data = loadCoverageData();
const emptySummary = summarize(withPositions([]));
const sum = (ops) => summarize(withPositions(buildLines(ops)));
const claim = (taskId) => ({ kind: "claim", specPath: SPECS[0], taskId });
const verdict = (ref, choice) => ({ kind: "verdict", ref, choice });

// Summary built by hand so claims can carry any surface value.
const withSurfaces = (surfaces) => ({
  items: surfaces.map((surface) => ({ claim: { surface }, verdict: null, verdictWord: "UNKNOWN", reasonCode: null })),
});

test("constants: five surfaces in fixed order, five statuses", () => {
  assert.deepEqual([...SURFACES], ["IDE", "CLI", "sub-agent", "Web", "Crew"]);
  assert.equal(STATUSES.length, 5);
});

test("five rows in order; Web and Crew show Not_Tested_Label, probed rows cite the probe file", () => {
  const { rows } = buildCoverage(data, emptySummary);
  assert.deepEqual(rows.map((r) => r.surface), [...SURFACES]);
  for (const r of rows.slice(3)) {
    assert.equal(r.tested, false);
    assert.equal(r.sourceFile, null);
    for (const s of Object.values(r.sources)) assert.equal(s, T.notTested);
  }
  for (const r of rows.slice(0, 3)) {
    assert.equal(r.tested, true);
    assert.equal(r.sourceFile, "docs/probes/README.md");
    for (const s of Object.values(r.sources)) assert.ok(STATUSES.includes(s));
  }
});

test("no row carries a forbidden state word as a status or label", () => {
  const { rows } = buildCoverage(data, emptySummary);
  for (const r of rows) {
    assert.doesNotMatch(r.surface, FORBIDDEN_WORDS);
    for (const s of Object.values(r.sources)) assert.doesNotMatch(s, FORBIDDEN_WORDS);
  }
  for (const s of STATUSES) assert.doesNotMatch(s, FORBIDDEN_WORDS);
});

test("malformed data is rejected, one example per error", () => {
  const bad = [
    [null, /not an object/],
    [{ surfaces: {} }, /no version/],
    [{ version: 1 }, /no surfaces/],
    [{ version: 1, surfaces: { Mobile: {} } }, /unknown surface/],
    [{ version: 1, surfaces: { IDE: { "task hook": "Fine" } } }, /unknown status/],
    [{ version: 1, surfaces: { IDE: { "mystery hook": "Captured" } } }, /unknown capture source/],
    [{ version: 1, surfaces: { IDE: { sourceFile: 3 } } }, /invalid sourceFile/],
  ];
  for (const [input, re] of bad) {
    assert.throws(() => validateCoverageData(input), (e) => e instanceof CoverageDataError && re.test(e.message));
  }
  assert.equal(validateCoverageData({ version: 1, surfaces: {} }).version, 1);
});

test("loadCoverageData throws a typed error for a missing or invalid file", () => {
  const dir = mkdtempSync(join(tmpdir(), "cov-"));
  try {
    assert.throws(() => loadCoverageData(join(dir, "none.json")), CoverageDataError);
    const p = join(dir, "bad.json");
    writeFileSync(p, "{ not json");
    assert.throws(() => loadCoverageData(p), CoverageDataError);
    writeFileSync(p, JSON.stringify({ surfaces: {} }));
    assert.throws(() => loadCoverageData(p), (e) => e.path === p && /no version/.test(e.message));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("per-surface claim counts", () => {
  const cov = buildCoverage(data, withSurfaces(["IDE", "IDE", "CLI", "sub-agent", "unknown"]));
  assert.deepEqual(cov.rows.map((r) => r.claims), [2, 1, 1, 0, 0]);
  assert.equal(cov.otherSurfaceClaims, 1);
});

test("zero-config: no verdicts gives 0 of M and the fixed text", () => {
  const cov = buildCoverage(data, sum([claim("1"), claim("2")]));
  assert.equal(cov.n, 0);
  assert.equal(cov.m, 2);
  assert.equal(cov.countLine, "verification coverage 0 of 2 tasks");
  assert.equal(cov.zeroConfigText, "coverage 0 of 2: no verifier configured");
  assert.equal(cov.reasonCounts.NO_VERIFIER, 0);
  assert.equal(cov.noVerdict, 2);
});

test("zero-config text is absent when M is 0 or a verifier ran", () => {
  const none = buildCoverage(data, emptySummary);
  assert.equal(none.zeroConfig, false);
  assert.equal(none.zeroConfigText, null);
  assert.equal(none.countLine, "verification coverage 0 of 0 tasks");
  const ran = buildCoverage(data, sum([claim("1"), verdict(0, 2)]));
  assert.equal(ran.n, 1);
  assert.equal(ran.zeroConfigText, null);
});

test("a PROVEN task only: N equals M", () => {
  const cov = buildCoverage(data, sum([claim("1"), verdict(0, 0)]));
  assert.equal(cov.n, 1);
  assert.equal(cov.m, 1);
});

test("reason-code counts over Current_Claims", () => {
  const cov = buildCoverage(
    data,
    sum([
      claim("1"), verdict(0, 3),
      claim("2"), verdict(1, 4),
      claim("3"), verdict(2, 4),
      claim("4"), verdict(3, 5),
      claim("5"), verdict(4, 0),
    ]),
  );
  assert.deepEqual(cov.reasonCounts, { NO_VERIFIER: 1, CAPTURE_INCOMPLETE: 2, SURFACE_UNSUPPORTED: 1 });
  assert.equal(cov.reasonLine, "NO_VERIFIER 1, CAPTURE_INCOMPLETE 2, SURFACE_UNSUPPORTED 1, no verdict yet 0");
  assert.equal(cov.noVerdict, 0);
  assert.equal(cov.n, 4);
  assert.equal(cov.m, 5);
});

test("one unverified claim next to a verifier-configured claim: NO_VERIFIER 0, no verdict yet 1", () => {
  const cov = buildCoverage(data, sum([claim("1"), verdict(0, 0), claim("2")]));
  assert.equal(cov.reasonCounts.NO_VERIFIER, 0);
  assert.equal(cov.noVerdict, 1);
  assert.equal(cov.reasonLine, "NO_VERIFIER 0, CAPTURE_INCOMPLETE 0, SURFACE_UNSUPPORTED 0, no verdict yet 1");
  assert.equal(cov.n, 1);
  assert.equal(cov.m, 2);
});

test("CLI row: task hook Unknown, sub-agent hooks Captured", () => {
  const cli = buildCoverage(data, emptySummary).rows[1];
  assert.equal(cli.sources["task hook"], "Unknown");
  assert.equal(cli.sources["sub-agent hooks"], "Captured");
  assert.equal(cli.sources["tool hook"], "Captured");
  assert.equal(cli.sources.git, "Captured");
});
