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
const table = (cols, rows) =>
  `<table><thead><tr>${cols.map(th).join("")}</tr></thead><tbody>\n${rows.join("\n")}\n</tbody></table>`;
// Definition grid: label and value are sibling spans inside one div (no Field/Value header row).
const grid = (items, cls = "") => `<div class="kv${cls ? ` ${cls}` : ""}">\n${items.join("\n")}\n</div>`;
const kv = (label, valueHtml) => `<span class="k">${label}</span>${valueHtml}`;
const vs = (html, cls) => `<span class="v${cls ? ` ${cls}` : ""}">${html}</span>`;
const fvs = (kind, scope, text, cls) => fact("span", kind, scope, text, `v${cls ? ` ${cls}` : ""}`);

const EXTRA_CSS = [
  `table{border-collapse:collapse;width:100%}`,
  `th,td{border:1px solid ${P.muted};padding:4px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}`,
  `.stamp{border:3px solid ${P.stampText}}`,
  `.stamp-PROVEN{border-style:solid}`,
  `.stamp-NOT_PROVEN{border-style:dashed}`,
  `.stamp-CONTRADICTED{border-style:double}`,
  `.stamp-UNKNOWN{border-style:dotted}`,
  `svg line.string{stroke:${P.red}}`,
  `.board{overflow-x:auto;padding:8px;border:4px solid ${P.muted};background-color:${P.corkBase};background-image:repeating-radial-gradient(circle at 18% 27%,${P.corkDark} 0,${P.corkDark} 2px,${P.corkBase} 2px,${P.corkBase} 9px),repeating-radial-gradient(circle at 73% 61%,${P.corkLight} 0,${P.corkLight} 1px,${P.corkBase} 1px,${P.corkBase} 6px)}`,
  `.board svg{max-width:100%;height:auto}`,
  `header{display:flex;align-items:center;gap:16px;flex-wrap:wrap}`,
  `@media print{th,td{border-color:${P.printBorder}}.stamp{border-color:${P.printBorder}}.case-head h2{background-color:${P.printBg};color:${P.printText};border:1px solid ${P.printBorder}}}`,
  `.kv{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:4px 16px;margin:8px 0}`,
  `.kv .k{color:${P.muted}}`,
  `.kv .v{overflow-wrap:anywhere}`,
  `.kv.compact{gap:2px 16px}`,
  `.hash,.mono{font-family:ui-monospace,Consolas,Menlo,monospace}`,
  `.tiles{display:flex;gap:12px;flex-wrap:wrap;margin:12px 0}`,
  `.tile{flex:1 1 140px;background:${P.panel};color:${P.text};border:3px solid ${P.muted};padding:8px 12px}`,
  `.tile .n{display:block;font-size:24px;font-weight:bold}`,
  `.tile .w{display:block;font-size:14px}`,
  `.t-PROVEN{border-color:${P.green}}`,
  `.t-NOT_PROVEN{border-color:${P.amber}}`,
  `.t-CONTRADICTED{border-color:${P.red}}`,
  `.t-UNKNOWN{border-color:${P.grey}}`,
  `.case{border-left:8px solid ${P.muted}}`,
  `.case.v-PROVEN{border-left-color:${P.green}}`,
  `.case.v-NOT_PROVEN{border-left-color:${P.amber}}`,
  `.case.v-CONTRADICTED{border-left-color:${P.red}}`,
  `.case.v-UNKNOWN{border-left-color:${P.grey}}`,
  `.case-head{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:8px}`,
  `.case-head h2{margin:0;padding:2px 16px;background-color:${P.tab};color:${P.stampText};border-radius:12px 12px 0 0;border-bottom:3px solid ${P.amber}}`,
  `.case-head .stamp{font-size:20px;padding:4px 16px;transform:rotate(-2deg)}`,
].join("\n");

function tiles(counts) {
  const one = (w) => `<div class="tile t-${w}"><span class="n">${counts[w]}</span><span class="w">${w}</span></div>`;
  return `<div class="tiles">${VERDICTS.map(one).join("")}</div>`;
}

function headerSvg() {
  // Evidence tag with a fingerprint: path, circle and ellipse elements only.
  const ridges = [
    [20, 19, P.tapeText],
    [17, 16, P.amber],
    [14, 13, P.tapeText],
    [11, 10, P.amber],
    [8, 7, P.tapeText],
    [5, 4, P.amber],
    [2.5, 2, P.tapeText],
  ];
  return [
    `<svg role="img" width="120" height="60" viewBox="0 0 120 60">`,
    `<title>${T.svgTitle}</title>`,
    `<desc>${T.svgDesc}</desc>`,
    `<path d="M17 28 C6 20 8 6 24 4 L24 7 C13 9 13 20 22 27 Z" fill="${P.muted}"/>`,
    `<path d="M4 30 L20 8 H106 Q114 8 114 16 V44 Q114 52 106 52 H20 Z" fill="${P.amber}"/>`,
    `<circle cx="20" cy="30" r="4" fill="${P.bg}"/>`,
    ...ridges.map(([rx, ry, c], i) => `<ellipse cx="${70 + i * 0.6}" cy="${30 + i * 0.4}" rx="${rx}" ry="${ry}" fill="${c}"/>`),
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

function beforeAfterText(b) {
  if (b.kind === "fail_to_pass") return T.baFailPass;
  if (b.kind === "pass_to_pass") return T.baPassPass;
  if (b.kind === "not_run") return T.baNotRun(plain(b.reasonSeg));
  if (b.kind === "unknown") return plain(b.valueSeg);
  return T.notApplicable;
}

function testHeldText(h) {
  if (h.kind === "owner-held") return T.heldOwner;
  if (h.kind === "agent-writable") return T.heldAgent;
  if (h.kind === "unknown") return plain(h.valueSeg);
  return T.notApplicable;
}

function caseSection(model, c) {
  const n = String(c.caseNumber);
  const word = VERDICTS.includes(c.verdict) ? c.verdict : "UNKNOWN";
  const chain = chainOf(model, c);
  const noRun = T.noRunRecorded;
  const rows = [
    kv(T.rowCaseNumber, fvs("caseNumber", n, T.caseLabel(c.caseNumber))),
    kv(T.rowClaimId, fvs("claimId", n, pl(c.claimId), "mono")),
    kv(T.rowSpecPath, fvs("specPath", n, pl(c.specPath), "mono")),
    kv(T.rowTaskId, vs(E(c.taskId), "mono")),
    kv(T.rowTaskText, vs(S(c.taskTextSeg))),
    kv(T.rowReasonCode, fvs("reasonCode", n, c.reasonCode === null ? T.noneRecorded : pl(c.reasonCode), "mono")),
    kv(
      T.rowEvidenceIds,
      fvs("evidenceId", n, Array.isArray(c.evidenceIds) ? pl(c.evidenceIds.join(", ")) : T.noEvidence, "mono"),
    ),
    kv(T.rowCommand, fvs("command", n, c.run ? plain(c.run.argvSeg) : noRun, "mono")),
    kv(T.rowExitCode, fvs("exitCode", n, c.run ? String(c.run.exitCode) : noRun)),
    kv(T.rowDuration, fvs("durationMs", n, c.run ? String(c.run.durationMs) : noRun)),
    kv(
      T.rowBaselineSha,
      fvs("baselineSha", n, c.baselineSha === null ? T.noneRecorded : pl(c.baselineSha), c.baselineSha === null ? "" : "hash"),
    ),
    kv(
      T.rowTreeFingerprint,
      fvs(
        "treeFingerprint",
        n,
        c.treeFingerprint === T.noSnapshot ? T.noSnapshot : pl(c.treeFingerprint),
        c.treeFingerprint === T.noSnapshot ? "" : "hash",
      ),
    ),
    kv(T.rowSurface, vs(E(c.surface) + (c.surfaceInferred ? escapeHtml(T.inferredSuffix) : ""))),
    kv(T.rowTestsChanged, fvs("testsChanged", n, testsChangedText(c.testsChanged))),
    kv(T.rowBeforeAfter, fvs("beforeAfter", n, beforeAfterText(c.beforeAfter))),
    kv(T.rowTestHeld, fvs("testHeld", n, testHeldText(c.testHeld))),
    kv(T.rowChainCheck, chain === T.afterBreak ? fvs("afterBreakLabel", n, chain) : vs(escapeHtml(chain))),
  ];

  const out = [
    `<section class="case v-${word}" id="case-${n}">`,
    `<div class="case-head"><h2>${L.caseHeading} ${n}</h2>${fact("span", "verdict", n, word, `stamp stamp-${word}`)}</div>`,
  ];
  out.push(grid(rows));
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
    kv(T.rowReportTime, vs(model.generatedAtTs === null ? T.noEntries : E(model.generatedAtTs), "mono")),
    kv(T.rowLedgerChain, vs(model.intact ? T.chainIntact : T.chainBrokenAt(model.firstBrokenSeq))),
    kv(T.rowLedgerEntries, vs(String(model.entryCount))),
    kv(T.rowHeadHash, fvs("headHash", "root", model.headHash, "hash")),
    kv(T.rowCoverage, vs(cov.countLine)),
    kv(T.rowCoverageNote, vs(cov.zeroConfigText ?? T.none)),
    kv(T.rowUnknownReasons, vs(cov.reasonLine)),
    kv(T.rowClaims, vs(claimsCount === 0 ? T.noClaims : String(claimsCount))),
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
    `<h1>${T.firstLine(model.summary.n, model.summary.m, cov.n, cov.m)}</h1>`,
    `<p class="coverage"><progress value="${cov.n}" max="${Math.max(cov.m, 1)}">${T.coverageBarLabel(cov.n, cov.m)}</progress> <span>${T.coverageBarLabel(cov.n, cov.m)}</span></p>`,
    tiles(model.summary.counts),
    `<h2>${L.summaryHeading}</h2>`,
    grid(summaryRows, "compact"),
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
