// HTML renderer (design: html.mjs). Pure: formats the Report_Model only. One self-contained file:
// inline style from buildCss, no script, no link, no external reference, no animation.
// Prose comes from T. Every Ledger value goes through redact and escapeHtml (renderSegs or E).
// Fact elements carry data-fact and data-scope; the set is the one MD_LAYOUT defines.
import { T, v, plain, renderSegs, escapeHtml, normalizeNl } from "./text.mjs";
import { PALETTE as P, buildCss } from "./palette.mjs";
import { MD_LAYOUT as L, openItemSegs } from "./facts.mjs";
import { VERDICTS, openItemsLine } from "./summary.mjs";
import { layoutBoard, renderBoardSvg } from "./board.mjs";

const pl = (x) => plain([v(x)]); // redacted plain text of one Ledger string
const E = (x) => escapeHtml(normalizeNl(pl(x))); // escaped Ledger string
const S = (segs) => renderSegs(segs, "html");
const scopeAttr = (s) => escapeHtml(normalizeNl(pl(s)));

/** A fact element. text is plain (already redacted) text, escaped here. */
const fact = (tag, kind, scope, text, cls) =>
  `<${tag}${cls ? ` class="${cls}"` : ""} data-fact="${kind}" data-scope="${scopeAttr(scope)}">${escapeHtml(normalizeNl(text))}</${tag}>`;
const ftd = (kind, scope, text, cls) => fact("td", kind, scope, text, cls);
const td = (html) => `<td>${html}</td>`;
const th = (text) => `<th scope="col">${text}</th>`;
const rowHead = (text) => `<th scope="row">${text}</th>`;
const table = (cols, rows) =>
  `<table><thead><tr>${cols.map(th).join("")}</tr></thead><tbody>\n${rows.join("\n")}\n</tbody></table>`;
const kv = (label, tdHtml) => `<tr>${rowHead(label)}${tdHtml}</tr>`;

const EXTRA_CSS = [
  `table{border-collapse:collapse;width:100%}`,
  `th,td{border:1px solid ${P.muted};padding:4px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}`,
  `.stamp{border:3px solid ${P.stampText}}`,
  `.stamp-PROVEN{border-style:solid}`,
  `.stamp-NOT_PROVEN{border-style:dashed}`,
  `.stamp-CONTRADICTED{border-style:double}`,
  `.stamp-UNKNOWN{border-style:dotted}`,
  `svg line.string{stroke:${P.red}}`,
  `.board{overflow-x:auto}`,
  `header{display:flex;align-items:center;gap:16px;flex-wrap:wrap}`,
  `@media print{th,td{border-color:${P.printBorder}}.stamp{border-color:${P.printBorder}}}`,
].join("\n");

function headerSvg() {
  return [
    `<svg role="img" width="160" height="60" viewBox="0 0 160 60">`,
    `<title>${T.svgTitle}</title>`,
    `<desc>${T.svgDesc}</desc>`,
    `<circle cx="122" cy="22" r="14" fill="${P.text}"/>`,
    `<ellipse cx="62" cy="44" rx="56" ry="8" fill="${P.grey}"/>`,
    `<ellipse cx="92" cy="52" rx="60" ry="6" fill="${P.muted}"/>`,
    `</svg>`,
  ].join("");
}

function chainOf(model, c) {
  if (c.openAfterBreak && !model.intact) return T.afterBreak;
  return model.intact ? T.chainOk : T.beforeBreak;
}

function chainLabel(model, pos) {
  if (model.intact) return T.chainOk;
  return pos < model.firstBrokenSeq ? T.beforeBreak : T.afterBreak;
}

function testsChangedText(tc) {
  if (tc === null) return T.noRunRecorded;
  if (tc.kind === "missing") return T.testsChangedMissing;
  if (tc.kind === "null") return T.testsChangedNull(plain(tc.reasonSeg));
  const parts = tc.pathsSegs.map((p) => plain(p));
  return `${T.testsChangedLabel}: ${parts.length === 0 ? T.none : parts.join(", ")}`;
}

function caseSection(model, c) {
  const n = String(c.caseNumber);
  const word = VERDICTS.includes(c.verdict) ? c.verdict : "UNKNOWN";
  const chain = chainOf(model, c);
  const noRun = T.noRunRecorded;
  const chainCell =
    chain === T.afterBreak ? td(fact("span", "afterBreakLabel", n, chain)) : td(escapeHtml(chain));
  const rows = [
    kv(T.rowCaseNumber, ftd("caseNumber", n, T.caseLabel(c.caseNumber))),
    kv(T.rowClaimId, ftd("claimId", n, pl(c.claimId))),
    kv(T.rowSpecPath, ftd("specPath", n, pl(c.specPath))),
    kv(T.rowTaskId, td(E(c.taskId))),
    kv(T.rowTaskText, td(S(c.taskTextSeg))),
    kv(T.rowVerdict, td(fact("span", "verdict", n, word, `stamp stamp-${word}`))),
    kv(T.rowReasonCode, ftd("reasonCode", n, c.reasonCode === null ? T.noneRecorded : pl(c.reasonCode))),
    kv(
      T.rowEvidenceIds,
      ftd("evidenceId", n, Array.isArray(c.evidenceIds) ? pl(c.evidenceIds.join(", ")) : T.noEvidence),
    ),
    kv(T.rowCommand, ftd("command", n, c.run ? plain(c.run.argvSeg) : noRun)),
    kv(T.rowExitCode, ftd("exitCode", n, c.run ? String(c.run.exitCode) : noRun)),
    kv(T.rowDuration, ftd("durationMs", n, c.run ? String(c.run.durationMs) : noRun)),
    kv(
      T.rowBaselineSha,
      ftd("baselineSha", n, c.baselineSha === null ? T.noneRecorded : pl(c.baselineSha), c.baselineSha === null ? "" : "hash"),
    ),
    kv(
      T.rowTreeFingerprint,
      ftd(
        "treeFingerprint",
        n,
        c.treeFingerprint === T.noSnapshot ? T.noSnapshot : pl(c.treeFingerprint),
        c.treeFingerprint === T.noSnapshot ? "" : "hash",
      ),
    ),
    kv(T.rowSurface, td(E(c.surface) + (c.surfaceInferred ? escapeHtml(T.inferredSuffix) : ""))),
    kv(T.rowTestsChanged, ftd("testsChanged", n, testsChangedText(c.testsChanged))),
    kv(T.rowChainCheck, chainCell),
  ];

  const out = [`<section class="case" id="case-${n}">`, `<h2>${L.caseHeading} ${n}</h2>`];
  out.push(table(L.columns.keyValue, rows));
  out.push(`<p class="muted">${T.testsChangedNote}</p>`);

  out.push(`<h3>${L.causeHeading}</h3>`);
  out.push(fact("p", "reasonText", n, c.reasonTextSeg ? plain(c.reasonTextSeg) : T.noVerdictYet));

  out.push(`<h3>${L.examinationHeading}</h3>`);
  out.push(
    table(
      L.columns.examination,
      c.evidenceTrail.map(
        (e) =>
          `<tr data-fact="evidenceTrailItem" data-scope="${n}">${td(String(e.pos))}${td(E(e.ts))}${td(E(e.type))}${td(escapeHtml(chainLabel(model, e.pos)))}</tr>`,
      ),
    ),
  );

  out.push(`<h3>${L.historyHeading}</h3>`);
  if (c.claimHistory.length === 0) out.push(`<p>${T.noEarlierClaims}</p>`);
  else {
    const M0 = "\u0001";
    const M1 = "\u0002";
    const intro = escapeHtml(T.historyIntro(c.claimHistory.length + 1, M0, M1))
      .replace(M0, () => E(c.taskId))
      .replace(M1, () => E(c.specPath));
    out.push(`<p>${intro}</p>`);
    out.push(
      table(
        L.columns.history,
        c.claimHistory.map(
          (h) =>
            `<tr data-fact="claimHistoryItem" data-scope="${n}">${td(E(h.claimId))}${td(h.verdict === null ? T.noVerdictYet : E(h.verdict))}${td(E(h.ts))}${td(String(h.ordinal))}</tr>`,
        ),
      ),
    );
  }
  out.push("</section>");
  return out.join("\n");
}

function boardSection(board) {
  const rows = board.tableRows.map(
    (r) =>
      `<tr class="board-row">${td(String(r.pos))}${td(E(r.ts))}${td(E(r.type))}${td(E(r.claimId))}${td(S(r.labelSegs))}</tr>`,
  );
  return [
    `<h2>${T.boardHeading}</h2>`,
    `<div class="board">`,
    renderBoardSvg(board),
    `</div>`,
    `<h3>${T.boardTableHeading}</h3>`,
    table([T.colSeq, T.colTime, T.colType, T.colClaimId, T.colLabel], rows),
  ].join("\n");
}

function coverageSection(model) {
  const out = [`<h2>${L.coverageHeading}</h2>`];
  const heads = [T.colTaskHook, T.colToolHook, T.colGit, T.colSubAgentHooks];
  const keys = ["task hook", "tool hook", "git", "sub-agent hooks"];
  out.push(
    table(
      L.columns.coverage,
      model.coverage.rows.map(
        (r) =>
          `<tr>${td(escapeHtml(r.surface))}${keys
            .map((k, i) => ftd("surfaceRowStatus", `${r.surface}/${heads[i]}`, r.sources[k]))
            .join("")}${td(r.sourceFile === null ? T.none : E(r.sourceFile))}${td(String(r.claims))}</tr>`,
      ),
    ),
  );
  out.push(`<p class="muted">${T.coverageNote}</p>`);

  out.push(`<h3>${L.terminationHeading}</h3>`);
  if (model.terminationGroups.length === 0) out.push(`<p>${T.noClaims}</p>`);
  else {
    out.push(
      table(
        L.columns.termination,
        model.terminationGroups.map(
          (g) =>
            `<tr data-fact="terminationStatus" data-scope="${scopeAttr(g.surface)}">${td(E(g.surface))}${td(escapeHtml(g.status))}${td(
              g.positions.length > 0 ? T.seqList(g.positions) : T.noEventRecorded,
            )}</tr>`,
        ),
      ),
    );
  }

  out.push(`<h3>${L.gapsHeading}</h3>`);
  const g = model.gaps;
  if (g.unreadableFile) out.push(`<p>${T.gapsUnreadableFile}</p>`);
  else if (!g.present) out.push(`<p>${T.gapsAbsent}</p>`);
  else {
    out.push(
      table(
        L.columns.gaps,
        g.records.map((r) => {
          const i = String(r.index);
          return `<tr>${td(i)}${ftd("gapTime", i, plain(r.tsSeg))}${ftd("gapEvent", i, plain(r.eventNameSeg))}${ftd("gapReason", i, plain(r.reasonSeg))}${ftd("gapSourceLabel", i, T.gapsSourceLabel)}</tr>`;
        }),
      ),
    );
    const count = String(g.unreadable);
    out.push(
      `<p>${fact("span", "unreadableGapLines", "root", count)}${T.unreadableGapLines(count).slice(count.length)}</p>`,
    );
  }
  return out.join("\n");
}

export function renderHtml(model) {
  const cov = model.coverage;
  const claimsCount = model.summary.m;
  const board = model.board ?? (model.cases.length > 0 ? layoutBoard(model.cases, []) : null);

  const summaryRows = [
    kv(T.rowReportTime, td(model.generatedAtTs === null ? T.noEntries : E(model.generatedAtTs))),
    kv(T.rowLedgerChain, td(model.intact ? T.chainIntact : T.chainBrokenAt(model.firstBrokenSeq))),
    kv(T.rowLedgerEntries, td(String(model.entryCount))),
    kv(T.rowHeadHash, ftd("headHash", "root", model.headHash, "hash")),
    kv(T.rowCoverage, td(cov.countLine)),
    kv(T.rowCoverageNote, td(cov.zeroConfigText ?? T.none)),
    kv(T.rowUnknownReasons, td(cov.reasonLine)),
    kv(T.rowClaims, td(claimsCount === 0 ? T.noClaims : String(claimsCount))),
  ];

  const out = [
    `<!DOCTYPE html>`,
    `<html lang="${T.htmlLang}">`,
    `<head>`,
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${T.htmlTitle}</title>`,
    `<style>\n${buildCss()}\n${EXTRA_CSS}\n</style>`,
    `</head>`,
    `<body>`,
    `<header>${headerSvg()}<p class="theme">${T.themeLine}</p></header>`,
    `<div class="tape">${T.tapeText}</div>`,
    `<main>`,
    `<h1>${T.firstLine(cov.n, cov.m)}</h1>`,
    `<p class="coverage"><progress value="${cov.n}" max="${Math.max(cov.m, 1)}">${T.coverageBarLabel(cov.n, cov.m)}</progress> <span>${T.coverageBarLabel(cov.n, cov.m)}</span></p>`,
    `<h2>${L.summaryHeading}</h2>`,
    table(L.columns.keyValue, summaryRows),
  ];

  for (const c of model.cases) out.push(caseSection(model, c));
  if (board !== null) out.push(boardSection(board));
  out.push(coverageSection(model));

  out.push(`<h2>${L.openItemsHeading}</h2>`);
  if (model.summary.open.length === 0) out.push(`<p>${T.noOpenItems}</p>`);
  else {
    out.push("<ul>");
    for (const item of model.summary.open) {
      const c = model.cases[item.caseNumber - 1];
      out.push(fact("li", "openItem", String(item.caseNumber), plain(openItemSegs(c, item))));
    }
    out.push("</ul>");
  }

  out.push(`<h2>${L.notShownHeading}</h2>`, "<ul>", ...T.notShown.map((b) => `<li>${b}</li>`), "</ul>");
  out.push(
    `<h2>${L.prLineHeading}</h2>`,
    `<p>${T.prLineNote}</p>`,
    fact("pre", "openItemsLine", "root", openItemsLine(model.summary, model.headHash)),
  );
  out.push(`</main>`, `</body>`, `</html>`, "");
  return out.join("\n");
}
