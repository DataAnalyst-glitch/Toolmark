import test from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runReport } from "../src/report/command.mjs";
import { writeFilesAtomic, assertLf } from "../src/report/write.mjs";
import { parseGaps } from "../src/report/gaps.mjs";
import { T } from "../src/report/text.mjs";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";
import { buildLines, ledgerLines, brokenLedger, gapLines, awfulString, SPECS } from "./report-arbitraries.mjs";

const REPORT_DIR = new URL("../src/report/", import.meta.url);

function makeRoot(lines, gaps) {
  const root = mkdtempSync(join(tmpdir(), "tm-report-"));
  mkdirSync(join(root, ".toolmark"), { recursive: true });
  if (lines !== null) writeFileSync(join(root, ".toolmark", "ledger.jsonl"), lines.map((l) => l + "\n").join(""));
  if (gaps !== undefined) writeFileSync(join(root, ".toolmark", "gaps.jsonl"), gaps.join("\n"));
  return root;
}

function run(root, extra = {}) {
  const out = [];
  const errs = [];
  const code = runReport({ root, log: (s) => out.push(s), err: (s) => errs.push(s), ...extra });
  return { code, out, errs };
}

const read = (root, name) => readFileSync(join(root, ".toolmark", name), "utf8");
const cleanup = (root) => rmSync(root, { recursive: true, force: true });

test("report modules import only node built-ins and the allowed modules", () => {
  const allowed = new Set(["../ledger.mjs", "../append.mjs", "../redact.mjs"]);
  const banned = /(child_process|node:net|node:http|node:https|node:dgram|node:dns|node:tls|tree\.mjs|run\.mjs|config\.mjs)/;
  for (const name of readdirSync(REPORT_DIR).filter((n) => n.endsWith(".mjs"))) {
    const src = readFileSync(new URL(name, REPORT_DIR), "utf8");
    const specs = [...src.matchAll(/^\s*import\s[^"']*["']([^"']+)["']/gm)].map((m) => m[1]);
    for (const s of specs) {
      assert.ok(!banned.test(s), `${name} imports ${s}`);
      const ok = s.startsWith("node:") || /^\.\/[\w-]+\.mjs$/.test(s) || allowed.has(s);
      assert.ok(ok, `${name} imports ${s}`);
    }
    assert.ok(!/shell\s*:\s*true/.test(src), `${name} uses a shell`);
  }
});

test("empty Ledger exits 0 and says no claims recorded", () => {
  const root = makeRoot(null);
  try {
    const { code, out } = run(root);
    assert.equal(code, 0);
    assert.ok(read(root, "report.md").includes(T.noClaims));
    assert.ok(read(root, "report.html").includes(T.noClaims));
    assert.equal(out.length, 3);
    assert.ok(out[2].startsWith("Open items before merge: 0"));
  } finally {
    cleanup(root);
  }
});

test("broken chain exits 1 and still writes both files", () => {
  const lines = buildLines([
    { kind: "claim", specPath: SPECS[0], taskId: "1" },
    { kind: "verdict", ref: 0, choice: 0 },
    { kind: "other" },
  ]);
  const e = JSON.parse(lines[1]);
  e.hash = e.hash[0] === "a" ? "b" + e.hash.slice(1) : "a" + e.hash.slice(1);
  lines[1] = JSON.stringify(e);
  const root = makeRoot(lines);
  try {
    const { code } = run(root);
    assert.equal(code, 1);
    assert.ok(existsSync(join(root, ".toolmark", "report.md")));
    assert.ok(existsSync(join(root, ".toolmark", "report.html")));
  } finally {
    cleanup(root);
  }
});

test("a write failure leaves the old file and exits non-zero", () => {
  const root = makeRoot(buildLines([{ kind: "claim", specPath: SPECS[0], taskId: "1" }]));
  try {
    writeFileSync(join(root, ".toolmark", "report.md"), "old\n");
    const failing = () => {
      const e = new Error("x");
      e.code = "EACCES";
      e.path = join(root, ".toolmark", "report.md");
      throw e;
    };
    const { code, errs } = run(root, { write: failing });
    assert.notEqual(code, 0);
    assert.match(errs.join("\n"), /could not write .*EACCES.*run node src\/cli\.mjs report again/);
    assert.equal(read(root, "report.md"), "old\n");
  } finally {
    cleanup(root);
  }
});

test("writeFilesAtomic: CR is refused and a failed rename removes temp files", () => {
  const root = makeRoot(null);
  try {
    const a = join(root, ".toolmark", "a.txt");
    writeFileSync(a, "old\n");
    assert.throws(() => writeFilesAtomic([{ path: a, content: "x\r\n" }]));
    assert.throws(() => assertLf("a\rb"));
    assert.equal(readFileSync(a, "utf8"), "old\n");
    const dirTarget = join(root, ".toolmark", "isdir");
    mkdirSync(dirTarget);
    assert.throws(() => writeFilesAtomic([{ path: dirTarget, content: "x\n" }]));
    assert.deepEqual(readdirSync(join(root, ".toolmark")).filter((n) => n.endsWith(".tmp")), []);
    writeFilesAtomic([{ path: join(root, "new", "deep", "f.md"), content: "ok\n" }]);
    assert.equal(readFileSync(join(root, "new", "deep", "f.md"), "utf8"), "ok\n");
  } finally {
    cleanup(root);
  }
});

test("a 2,000-entry Ledger reports in under 2 seconds", () => {
  const ops = [];
  for (let i = 0; i < 1000; i++) {
    ops.push({ kind: "claim", specPath: SPECS[i % 3], taskId: String(i) });
    ops.push({ kind: "verdict", ref: i, choice: i % 6 });
  }
  const root = makeRoot(buildLines(ops));
  try {
    const t0 = Date.now();
    const { code } = run(root);
    const ms = Date.now() - t0;
    assert.equal(code, 0);
    assert.ok(ms < 2000, `took ${ms} ms`);
  } finally {
    cleanup(root);
  }
});

test("the root option is honored", () => {
  const a = makeRoot(buildLines([{ kind: "claim", specPath: SPECS[0], taskId: "1" }]));
  const b = makeRoot(null);
  try {
    run(a);
    assert.ok(existsSync(join(a, ".toolmark", "report.md")));
    assert.ok(!existsSync(join(b, ".toolmark", "report.md")));
    assert.ok(!read(a, "report.md").includes(T.noClaims) || read(a, "report.md").includes("Case file"));
  } finally {
    cleanup(a);
    cleanup(b);
  }
});

// Feature: toolmark-report, Property 5: Rendering the same Ledger twice is byte-identical
test("Property 5: same Ledger twice gives identical files", () => {
  fc.assert(
    fc.property(ledgerLines, (lines) => {
      const a = makeRoot(lines);
      const b = makeRoot(lines);
      try {
        run(a);
        run(b);
        run(a);
        assert.equal(read(a, "report.md"), read(b, "report.md"));
        assert.equal(read(a, "report.html"), read(b, "report.html"));
      } finally {
        cleanup(a);
        cleanup(b);
      }
    }),
    { numRuns: 15 },
  );
});

// Feature: toolmark-report, Property 6: The report command never mutates the Ledger
test("Property 6: the Ledger file is unchanged by report", () => {
  fc.assert(
    fc.property(fc.oneof(ledgerLines, brokenLedger.map((x) => x.lines)), (lines) => {
      const root = makeRoot(lines);
      try {
        const before = readFileSync(join(root, ".toolmark", "ledger.jsonl"));
        run(root);
        const after = readFileSync(join(root, ".toolmark", "ledger.jsonl"));
        assert.ok(before.equals(after));
      } finally {
        cleanup(root);
      }
    }),
    { numRuns: 15 },
  );
});

// Feature: toolmark-report, Property 9: Report files contain no CR character
test("Property 9: no CR in report files", () => {
  fc.assert(
    fc.property(awfulString, awfulString, (text, spec) => {
      const base = Date.UTC(2026, 10, 30);
      const e1 = buildEntry(1, new Date(base + 1000).toISOString(), "claim", {
        claimId: "c-1",
        specPath: spec,
        taskId: "1",
        taskText: text,
        surface: "ide",
      }, GENESIS);
      const e2 = buildEntry(2, new Date(base + 2000).toISOString(), "verdict", {
        claimId: "c-1",
        taskId: "1",
        verdict: "UNKNOWN",
        reasonCode: "NO_VERIFIER",
        reasonText: text,
        evidence: "no evidence exists",
      }, e1.hash);
      const root = makeRoot([serializeEntry(e1), serializeEntry(e2)]);
      try {
        run(root);
        assert.ok(!read(root, "report.md").includes("\r"));
        assert.ok(!read(root, "report.html").includes("\r"));
      } finally {
        cleanup(root);
      }
    }),
    { numRuns: 25 },
  );
});

// Feature: toolmark-report, Property 16: gaps.jsonl handling never crashes and counts every unreadable line
test("Property 16 (report half): gap files never crash the report and unreadable lines are counted", () => {
  fc.assert(
    fc.property(ledgerLines, gapLines, (lines, gaps) => {
      const root = makeRoot(lines, gaps);
      try {
        const { code } = run(root);
        assert.equal(code, 0);
        const n = parseGaps(gaps).unreadable;
        const md = read(root, "report.md");
        const html = read(root, "report.html");
        if (gaps.length > 0) {
          assert.ok(md.includes(T.unreadableGapLines(n)), "markdown count");
          assert.ok(html.replace(/<[^>]*>/g, "").includes(T.unreadableGapLines(n)), "html count");
        }
      } finally {
        cleanup(root);
      }
    }),
    { numRuns: 20 },
  );
});

test("a missing gaps.jsonl shows the absent text and an unreadable one does not crash", () => {
  const root = makeRoot(buildLines([{ kind: "claim", specPath: SPECS[0], taskId: "1" }]));
  try {
    assert.equal(run(root).code, 0);
    assert.ok(read(root, "report.md").includes(T.gapsAbsent));
    mkdirSync(join(root, ".toolmark", "gaps.jsonl"));
    assert.equal(run(root).code, 0);
    assert.ok(read(root, "report.md").includes(T.gapsUnreadableFile));
  } finally {
    cleanup(root);
  }
});
