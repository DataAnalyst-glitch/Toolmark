import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyChain, parseEntry } from "../src/ledger.mjs";
import { buildFixtureText } from "../scripts/build-fixture-ledger.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = join(root, "test", "fixtures", "report-ledger.jsonl");
const sourcePath = join(root, "test", "fixtures", "report-ledger.source.json");
const committedMd = join(root, "docs", "demo", "report.md");
const committedHtml = join(root, "docs", "demo", "report.html");
const outDir = mkdtempSync(join(tmpdir(), "tm-report-out-"));
test.after(() => rmSync(outDir, { recursive: true, force: true }));
const mdPath = join(outDir, "report.md");
const htmlPath = join(outDir, "report.html");

const fixtureBytes = () => readFileSync(fixturePath);
const lines = () => fixtureBytes().toString("utf8").split("\n").filter((l) => l !== "");
const entries = () => lines().map((l) => parseEntry(l));
const runDemo = () => execFileSync(process.execPath, [join(root, "scripts", "demo.mjs")], { cwd: tmpdir(), encoding: "utf8", env: { ...process.env, TOOLMARK_DEMO_OUT: outDir } });

test("17.6 builder output equals the checked-in fixture byte for byte", () => {
  const built = buildFixtureText(readFileSync(sourcePath, "utf8"));
  assert.ok(Buffer.from(built, "utf8").equals(fixtureBytes()));
  assert.ok(!built.includes("\r"));
});

test("17.6 fixture passes verifyChain", () => {
  assert.equal(verifyChain(lines()).intact, true);
});

test("17.5 fixture covers every verdict, reason code, supersede, run and redaction", () => {
  const es = entries();
  const verdicts = es.filter((e) => e.type === "verdict").map((e) => e.payload);
  for (const w of ["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"]) assert.ok(verdicts.some((v) => v.verdict === w), w);
  for (const c of ["NO_VERIFIER", "CAPTURE_INCOMPLETE", "SURFACE_UNSUPPORTED"]) {
    assert.ok(verdicts.some((v) => v.verdict === "UNKNOWN" && v.reasonCode === c), c);
  }
  const claims = es.filter((e) => e.type === "claim").map((e) => e.payload);
  const byTask = new Map();
  for (const c of claims) byTask.set(c.taskId, [...(byTask.get(c.taskId) ?? []), c.claimId]);
  const twice = [...byTask.values()].find((ids) => ids.length === 2);
  assert.ok(twice);
  const word = (id) => verdicts.find((v) => v.claimId === id).verdict;
  assert.deepEqual([word(twice[0]), word(twice[1])], ["CONTRADICTED", "PROVEN"]);
  const findings = es.filter((e) => e.type === "finding").map((e) => e.payload);
  assert.ok(findings.some((f) => Array.isArray(f.argv) && Number.isInteger(f.exitCode) && Number.isInteger(f.durationMs)));
  assert.ok(findings.some((f) => Object.values(f).includes("[REDACTED]")));
  assert.ok(!readdirSync(join(root, "test", "fixtures")).some((n) => n.startsWith(".env")));
});

test("17.4 17.11 demo twice: identical Demo_Files, no CR, equal to committed files", () => {
  const committed = [readFileSync(committedMd), readFileSync(committedHtml)];
  runDemo();
  const first = [readFileSync(mdPath), readFileSync(htmlPath)];
  runDemo();
  const second = [readFileSync(mdPath), readFileSync(htmlPath)];
  for (let i = 0; i < 2; i++) {
    assert.ok(first[i].equals(second[i]));
    assert.ok(first[i].equals(committed[i]));
    assert.ok(!first[i].includes(13));
  }
});

test("17.7 17.8 17.9 17.10 output, last line, fixture and .toolmark untouched, under 10 s", () => {
  const before = fixtureBytes();
  const ledger = join(root, ".toolmark", "ledger.jsonl");
  const ledgerBefore = existsSync(ledger) ? readFileSync(ledger) : null;
  const toolmarkMtime = existsSync(join(root, ".toolmark")) ? statSync(join(root, ".toolmark")).mtimeMs : null;
  const t0 = Date.now();
  const out = runDemo().split("\n").filter((l) => l !== "");
  assert.ok(Date.now() - t0 < 10000);
  assert.ok(out.includes("Ledger chain broken at seq 5."));
  assert.ok(out.some((l) => l.startsWith("Open items before merge: ")));
  assert.equal(out[out.length - 1], htmlPath);
  assert.ok(out.includes(mdPath));
  assert.ok(fixtureBytes().equals(before));
  if (ledgerBefore) assert.ok(readFileSync(ledger).equals(ledgerBefore));
  if (toolmarkMtime !== null) assert.equal(statSync(join(root, ".toolmark")).mtimeMs, toolmarkMtime);
  assert.ok(!readdirSync(tmpdir()).some((n) => n.startsWith("toolmark-demo-")));
});

test("17.1 package.json has the demo script and no new dependency", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(pkg.scripts.demo, "node scripts/demo.mjs");
  assert.equal(pkg.dependencies, undefined);
});

test("1.11 ci.yml demo step has no if: line", () => {
  assert.doesNotMatch(readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8"), /^\s*if:/m);
});
