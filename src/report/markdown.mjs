// Markdown renderer (design: Markdown_Report layout (fixed)). Pure: formats the Report_Model only.
// No marker, no hidden text, LF only. Prose comes from T; Ledger values go through renderSegs.
// The renderer writes no "<" or ">" of its own: they can appear only inside escaped or code-span values.
import { T, f, v, plain, renderSegs, codeSpanMd } from "./text.mjs";
import { MD_LAYOUT as L, openItemSegs } from "./facts.mjs";
import { VERDICTS, openItemsLine } from "./summary.mjs";

const cell = (segs) => renderSegs(segs, "mdCell");
// Fixed text may hold a backtick (the ledger-verify hint); it is escaped so the visible text of a
// bullet equals the oneLine text. Fixed text never holds another Markdown special character.
const para = (segs) =>
  segs.map((s) => (s[0] === "f" ? s[1].replace(/`/g, "\\`") : renderSegs([s], "md"))).join("");
const led = (x) => cell([v(x)]);
const code = (x) => codeSpanMd(plain([v(x)]), { cell: true });
const row = (cells) => `| ${cells.join(" | ")} |`;
const table = (cols, rows) => [row(cols), row(cols.map(() => "---")), ...rows.map(row)];

/** Split a template made with marker characters into the fixed pieces around the markers. */
const MARK = (i) => String.fromCharCode(1 + i);
function fill(template, values) {
  const segs = [];
  let rest = template;
  values.forEach((value, i) => {
    const at = rest.indexOf(MARK(i));
    if (at > 0) segs.push(f(rest.slice(0, at)));
    segs.push(...value);
    rest = rest.slice(at + 1);
  });
  if (rest !== "") segs.push(f(rest));
  return segs;
}

function chainLabel(model, pos) {
  if (model.intact) return T.chainOk;
  return pos < model.firstBrokenSeq ? T.beforeBreak : T.afterBreak;
}

function testsChangedSegs(tc) {
  if (tc === null) return [f(T.noRunRecorded)];
  if (tc.kind === "missing") return [f(T.testsChangedMissing)];
  if (tc.kind === "null") return fill(T.testsChangedNull(MARK(0)), [tc.reasonSeg]);
  const segs = [f(`${T.testsChangedLabel}: `)];
  if (tc.pathsSegs.length === 0) segs.push(f(T.none));
  tc.pathsSegs.forEach((p, i) => {
    if (i > 0) segs.push(f(", "));
    segs.push(...p);
  });
  return segs;
}

function beforeAfterSegs(b) {
  if (b.kind === "fail_to_pass") return [f(T.baFailPass)];
  if (b.kind === "pass_to_pass") return [f(T.baPassPass)];
  if (b.kind === "not_run") return fill(T.baNotRun(MARK(0)), [b.reasonSeg]);
  if (b.kind === "unknown") return b.valueSeg;
  return [f(T.notApplicable)];
}

function testHeldSegs(h) {
  if (h.kind === "owner-held") return [f(T.heldOwner)];
  if (h.kind === "agent-writable") return [f(T.heldAgent)];
  if (h.kind === "unknown") return h.valueSeg;
  return [f(T.notApplicable)];
}

function caseSection(model, c) {
  const word = VERDICTS.includes(c.verdict) ? c.verdict : "UNKNOWN";
  const chain = c.openAfterBreak && !model.intact ? T.afterBreak : model.intact ? T.chainOk : T.beforeBreak;
  const noRun = T.noRunRecorded;
  const surface = [v(c.surface), ...(c.surfaceInferred ? [f(T.inferredSuffix)] : [])];
  const rows = [
    [T.rowCaseNumber, T.caseLabel(c.caseNumber)],
    [T.rowClaimId, led(c.claimId)],
    [T.rowSpecPath, led(c.specPath)],
    [T.rowTaskId, led(c.taskId)],
    [T.rowTaskText, cell(c.taskTextSeg)],
    [T.rowVerdict, word],
    [T.rowReasonCode, c.reasonCode === null ? T.noneRecorded : led(c.reasonCode)],
    [T.rowEvidenceIds, Array.isArray(c.evidenceIds) ? led(c.evidenceIds.join(", ")) : T.noEvidence],
    [T.rowCommand, c.run ? cell(c.run.argvSeg) : noRun],
    [T.rowExitCode, c.run ? String(c.run.exitCode) : noRun],
    [T.rowDuration, c.run ? String(c.run.durationMs) : noRun],
    [T.rowBaselineSha, c.baselineSha === null ? T.noneRecorded : code(c.baselineSha)],
    [T.rowTreeFingerprint, c.treeFingerprint === T.noSnapshot ? T.noSnapshot : code(c.treeFingerprint)],
    [T.rowSurface, cell(surface)],
    [T.rowTestsChanged, cell(testsChangedSegs(c.testsChanged))],
    [T.rowBeforeAfter, cell(beforeAfterSegs(c.beforeAfter))],
    [T.rowTestHeld, cell(testHeldSegs(c.testHeld))],
    [T.rowChainCheck, chain],
  ];
  const out = [`## ${L.caseHeading} ${c.caseNumber}`, "", ...table(L.columns.keyValue, rows), ""];

  out.push(`### ${L.causeHeading}`, "", c.reasonTextSeg ? para(c.reasonTextSeg) : T.noVerdictYet, "");

  out.push(`### ${L.examinationHeading}`, "");
  out.push(
    ...table(
      L.columns.examination,
      c.evidenceTrail.map((e) => [String(e.pos), led(e.ts), led(e.type), chainLabel(model, e.pos)]),
    ),
    "",
  );

  out.push(`### ${L.historyHeading}`, "");
  if (c.claimHistory.length === 0) out.push(T.noEarlierClaims, "");
  else {
    const intro = fill(T.historyIntro(c.claimHistory.length + 1, MARK(0), MARK(1)), [[v(c.taskId)], [v(c.specPath)]]);
    out.push(para(intro), "");
    out.push(
      ...table(
        L.columns.history,
        c.claimHistory.map((h) => [
          led(h.claimId),
          h.verdict === null ? T.noVerdictYet : led(h.verdict),
          led(h.ts),
          String(h.ordinal),
        ]),
      ),
      "",
    );
  }
  return out;
}

function coverageSection(model) {
  const out = [`## ${L.coverageHeading}`, ""];
  out.push(
    ...table(
      L.columns.coverage,
      model.coverage.rows.map((r) => [
        r.surface,
        r.sources["task hook"],
        r.sources["tool hook"],
        r.sources.git,
        r.sources["sub-agent hooks"],
        r.sourceFile === null ? T.none : led(r.sourceFile),
        String(r.claims),
      ]),
    ),
    "",
    T.coverageNote,
    "",
  );

  out.push(`### ${L.terminationHeading}`, "");
  if (model.terminationGroups.length === 0) out.push(T.noClaims, "");
  else {
    out.push(
      ...table(
        L.columns.termination,
        model.terminationGroups.map((g) => [
          led(g.surface),
          g.status,
          g.positions.length > 0 ? T.seqList(g.positions) : T.noEventRecorded,
        ]),
      ),
      "",
    );
  }

  out.push(`### ${L.gapsHeading}`, "");
  const g = model.gaps;
  if (g.unreadableFile) out.push(T.gapsUnreadableFile, "");
  else if (!g.present) out.push(T.gapsAbsent, "");
  else {
    out.push(
      ...table(
        L.columns.gaps,
        g.records.map((r) => [String(r.index), cell(r.tsSeg), cell(r.eventNameSeg), cell(r.reasonSeg), T.gapsSourceLabel]),
      ),
      "",
      T.unreadableGapLines(g.unreadable),
      "",
    );
  }
  return out;
}

export function renderMarkdown(model) {
  const cov = model.coverage;
  const claimsCount = model.summary.m;
  const summaryRows = [
    [T.rowReportTime, model.generatedAtTs === null ? T.noEntries : led(model.generatedAtTs)],
    [T.rowLedgerChain, model.intact ? T.chainIntact : T.chainBrokenAt(model.firstBrokenSeq)],
    [T.rowLedgerEntries, String(model.entryCount)],
    [T.rowHeadHash, code(model.headHash)],
    [T.rowCoverage, cov.countLine],
    [T.rowCoverageNote, cov.zeroConfigText ?? T.none],
    [T.rowUnknownReasons, cov.reasonLine],
    [T.rowClaims, claimsCount === 0 ? T.noClaims : String(claimsCount)],
  ];

  const out = [`# ${T.firstLine(model.summary.n, model.summary.m, cov.n, cov.m)}`, "", `## ${L.summaryHeading}`, "", ...table(L.columns.keyValue, summaryRows), ""];

  for (const c of model.cases) out.push(...caseSection(model, c));

  out.push(...coverageSection(model));

  out.push(`## ${L.openItemsHeading}`, "");
  if (model.summary.open.length === 0) out.push(T.noOpenItems);
  else {
    for (const item of model.summary.open) {
      const c = model.cases[item.caseNumber - 1];
      out.push(`- ${para(openItemSegs(c, item))}`);
    }
  }
  out.push("");

  out.push(`## ${L.notShownHeading}`, "");
  for (const b of T.notShown) out.push(`- ${b}`);
  out.push("");

  out.push(`## ${L.prLineHeading}`, "", T.prLineNote, "", "```text", openItemsLine(model.summary, model.headHash), "```", "");

  return out.join("\n");
}
