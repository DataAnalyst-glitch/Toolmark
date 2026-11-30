// The report command (design: command.mjs). Reads the Ledger, gaps.jsonl and the probe data,
// builds one model, writes report.md and report.html. Never reads the Verifier_Config.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readLines } from "../append.mjs";
import { buildModel } from "./model.mjs";
import { parseGaps } from "./gaps.mjs";
import { loadCoverageData } from "./coverage.mjs";
import { renderMarkdown } from "./markdown.mjs";
import { renderHtml } from "./html.mjs";
import { openItemsLine } from "./summary.mjs";
import { writeFilesAtomic } from "./write.mjs";

function readGapsFile(root) {
  let text;
  try {
    text = readFileSync(join(root, ".toolmark", "gaps.jsonl"), "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return parseGaps(null);
    return parseGaps(null, { unreadableFile: true });
  }
  return parseGaps(text.split("\n"));
}

/**
 * Returns the exit code. opts.write replaces writeFilesAtomic (tests); opts.log and opts.err
 * replace console output (tests).
 */
export function runReport({ root, write = writeFilesAtomic, log = console.log, err = console.error }) {
  let coverage;
  try {
    coverage = loadCoverageData();
  } catch (e) {
    err(
      `coverage data is missing or invalid: ${e.path ?? "src/report/probe-coverage.json"}; ` +
        "the report cannot classify Kiro surfaces until it is restored or reset to the template",
    );
    return 1;
  }

  let lines;
  try {
    lines = readLines(root);
  } catch (e) {
    err(`could not read the Ledger (${e.code ?? "ERROR"}); check that .toolmark/ledger.jsonl is readable, then run node src/cli.mjs report again`);
    return 1;
  }

  const model = buildModel(lines, coverage, readGapsFile(root));
  const mdPath = join(root, ".toolmark", "report.md");
  const htmlPath = join(root, ".toolmark", "report.html");
  try {
    write([
      { path: mdPath, content: renderMarkdown(model) },
      { path: htmlPath, content: renderHtml(model) },
    ]);
  } catch (e) {
    err(
      `could not write ${e.path ?? mdPath} (${e.code ?? "ERROR"}); ` +
        "check that the directory exists and is writable, then run node src/cli.mjs report again",
    );
    return 2;
  }

  log(mdPath);
  log(htmlPath);
  log(openItemsLine(model.summary, model.headHash));
  return model.intact ? 0 : 1;
}
