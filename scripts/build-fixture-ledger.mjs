// Builds test/fixtures/report-ledger.jsonl from report-ledger.source.json with the real chain code.
// Run by hand: node scripts/build-fixture-ledger.mjs [outPath]. Fake data only.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
export const SOURCE_PATH = join(root, "test", "fixtures", "report-ledger.source.json");
export const FIXTURE_PATH = join(root, "test", "fixtures", "report-ledger.jsonl");
export const BASE_TIME_MS = Date.parse("2026-01-01T00:00:00.000Z");

/** Returns the fixture text: one canonical JSON line per entry, LF after each line. */
export function buildFixtureText(sourceText) {
  const rows = JSON.parse(sourceText);
  let prev = GENESIS;
  let out = "";
  rows.forEach((row, i) => {
    const ts = new Date(BASE_TIME_MS + row.tsOffsetMs).toISOString();
    const entry = buildEntry(i + 1, ts, row.type, row.payload, prev);
    prev = entry.hash;
    out += serializeEntry(entry) + "\n";
  });
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ? resolve(process.argv[2]) : FIXTURE_PATH;
  writeFileSync(out, buildFixtureText(readFileSync(SOURCE_PATH, "utf8")), "utf8");
  console.log(out);
}
