// npm run demo: renders the fixture Ledger into docs/demo/ and shows the tamper check on a copy.
// Reads only test/fixtures/report-ledger.jsonl. Writes only docs/demo/report.md and report.html.
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyChain } from "../src/ledger.mjs";
import { buildModel } from "../src/report/model.mjs";
import { loadCoverageData } from "../src/report/coverage.mjs";
import { renderMarkdown } from "../src/report/markdown.mjs";
import { renderHtml } from "../src/report/html.mjs";
import { openItemsLine } from "../src/report/summary.mjs";
import { writeFilesAtomic } from "../src/report/write.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = join(root, "test", "fixtures", "report-ledger.jsonl");
// Output folder: first argument, else TOOLMARK_DEMO_OUT, else docs/demo.
const outDir = resolve(process.argv[2] || process.env.TOOLMARK_DEMO_OUT || join(root, "docs", "demo"));
const mdPath = join(outDir, "report.md");
const htmlPath = join(outDir, "report.html");

const readLines = (p) => readFileSync(p, "utf8").split(/\r?\n/).filter((l) => l !== "");

const lines = readLines(fixture);
const model = buildModel(lines, loadCoverageData(), null);
writeFilesAtomic([
  { path: mdPath, content: renderMarkdown(model) },
  { path: htmlPath, content: renderHtml(model) },
]);
console.log(mdPath);
console.log(htmlPath);

// Tamper step: change one byte of the copy, never of the fixture.
const tmp = mkdtempSync(join(tmpdir(), "toolmark-demo-"));
try {
  const copy = join(tmp, "report-ledger.jsonl");
  copyFileSync(fixture, copy);
  const text = readFileSync(copy, "utf8");
  const target = lines.slice(0, 4).join("\n").length + 1 + 12; // inside the fifth entry, fixed offset
  const flipped = text[target] === "x" ? "y" : "x";
  writeFileSync(copy, text.slice(0, target) + flipped + text.slice(target + 1));
  const r = verifyChain(readLines(copy));
  console.log(`Ledger chain broken at seq ${r.firstBrokenSeq}.`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(openItemsLine(model.summary, model.headHash));
console.log(htmlPath);

