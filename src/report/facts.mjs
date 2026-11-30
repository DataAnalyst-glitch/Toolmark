// Fact registry, the fixed Markdown layout table and the Markdown fact extractor
// (design: facts.mjs: fact-set extraction design). Pure. The Markdown_Report has no markers:
// a fact is identified by heading text, row label and column name, all taken from MD_LAYOUT.
// The HTML extractor reads data-fact and data-scope attributes with built-in regular expressions.
import { T, f, v, visibleMd, normalizeNl, unescapeHtml } from "./text.mjs";
import { nextStep, VERDICTS } from "./summary.mjs";

export const FACTS = Object.freeze([
  "caseNumber",
  "claimId",
  "specPath",
  "verdict",
  "reasonCode",
  "reasonText",
  "evidenceId",
  "command",
  "exitCode",
  "durationMs",
  "baselineSha",
  "treeFingerprint",
  "testsChanged",
  "beforeAfter",
  "testHeld",
  "afterBreakLabel",
  "evidenceTrailItem",
  "claimHistoryItem",
  "surfaceRowStatus",
  "terminationStatus",
  "openItem",
  "openItemsLine",
  "headHash",
  "gapTime",
  "gapEvent",
  "gapReason",
  "gapSourceLabel",
  "unreadableGapLines",
]);

// Every Markdown heading, case row label and table column, in one place.
export const MD_LAYOUT = Object.freeze({
  summaryHeading: T.summaryHeading,
  caseHeading: T.caseFile, // "Case file N"
  causeHeading: T.causeOfVerdict,
  examinationHeading: T.examination,
  historyHeading: T.claimHistory,
  coverageHeading: T.coverageHeading,
  terminationHeading: T.terminationHeading,
  gapsHeading: T.gapsHeading,
  openItemsHeading: T.openItemsHeading,
  notShownHeading: T.notShownHeading,
  prLineHeading: T.prLineHeading,
  summaryRows: Object.freeze({
    [T.rowHeadHash]: "headHash",
  }),
  caseRows: Object.freeze({
    [T.rowCaseNumber]: "caseNumber",
    [T.rowClaimId]: "claimId",
    [T.rowSpecPath]: "specPath",
    [T.rowVerdict]: "verdict",
    [T.rowReasonCode]: "reasonCode",
    [T.rowEvidenceIds]: "evidenceId",
    [T.rowCommand]: "command",
    [T.rowExitCode]: "exitCode",
    [T.rowDuration]: "durationMs",
    [T.rowBaselineSha]: "baselineSha",
    [T.rowTreeFingerprint]: "treeFingerprint",
    [T.rowTestsChanged]: "testsChanged",
    [T.rowBeforeAfter]: "beforeAfter",
    [T.rowTestHeld]: "testHeld",
    [T.rowChainCheck]: "afterBreakLabel",
  }),
  // display-only case rows (no fact kind)
  caseDisplayRows: Object.freeze([T.rowTaskId, T.rowTaskText, T.rowSurface]),
  columns: Object.freeze({
    keyValue: [T.colField, T.colValue],
    examination: [T.colSeq, T.colTime, T.colType, T.colChainCheck],
    history: [T.colClaimId, T.colVerdict, T.colDate, T.colOrder],
    coverage: [T.colSurface, T.colTaskHook, T.colToolHook, T.colGit, T.colSubAgentHooks, T.colProbeFile, T.colClaims],
    termination: [T.colSurface, T.colStatus, T.colPositions],
    gaps: [T.colIndex, T.colTime, T.colEvent, T.colReason, T.colSource],
  }),
});

const SEP = "\u0000";
export const factKey = (kind, scope, value) => `${kind}${SEP}${scope}${SEP}${value}`;

// ---- values shared by both renderers ----

/** Segments for the Open items bullet of one item (case: model case, item: summarize item). */
export function openItemSegs(c, item) {
  const word = VERDICTS.includes(c.verdict) ? c.verdict : "UNKNOWN";
  const code = c.reasonCode === null ? f(T.noneRecorded) : v(c.reasonCode);
  const text = c.reasonTextSeg ?? [f(T.noVerdictYet)];
  const ids = Array.isArray(c.evidenceIds) ? v(c.evidenceIds.join(", ")) : f(T.noEvidence);
  return [
    f(`${T.openItemCase(c.caseNumber)}; ${word}; ${T.openItemReason} `),
    code,
    f(": "),
    ...text,
    f(`; ${T.openItemEvidence} `),
    ids,
    f(`; ${T.openItemNextStep}: ${nextStep(item)}`),
    ...(item.allowed ? [f(`; ${T.openItemAllowed}`)] : []),
  ];
}

// ---- Markdown extractor ----

const DELIM = /^:?-+:?$/;

/** Split one table row on unescaped pipes outside code spans. Returns trimmed raw cells. */
function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  const cells = [];
  let cur = "";
  let i = 0;
  let closed = false;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length) {
      cur += c + s[i + 1];
      i += 2;
    } else if (c === "`") {
      let k = 0;
      while (s[i + k] === "`") k++;
      const fence = "`".repeat(k);
      let j = i + k;
      let close = -1;
      while (j < s.length) {
        if (s[j] === "`") {
          let r = 0;
          while (s[j + r] === "`") r++;
          if (r === k) {
            close = j;
            break;
          }
          j += r;
        } else j++;
      }
      if (close < 0) {
        cur += fence;
        i += k;
      } else {
        cur += s.slice(i, close + k);
        i = close + k;
      }
    } else if (c === "|") {
      cells.push(cur.trim());
      cur = "";
      i++;
      closed = true;
      continue;
    } else {
      cur += c;
      i++;
    }
    closed = false;
  }
  if (!closed || cur.trim() !== "") cells.push(cur.trim());
  return cells;
}

const cellText = (raw) => normalizeNl(visibleMd(raw, { cell: true }));
const lineText = (raw) => normalizeNl(visibleMd(raw, { cell: false }));

/** Returns a Set of factKey strings read from a Markdown_Report by its fixed layout. */
export function extractFactsMd(md) {
  const out = new Set();
  const add = (kind, scope, value) => out.add(factKey(kind, scope, value));
  const lines = String(md).split("\n");
  const L = MD_LAYOUT;
  let section = null; // summary | case | coverage | open | pr | other
  let sub = null; // main | cause | exam | history | term | gaps
  let caseNo = "";
  let rowIndex = 0;
  let header = [];
  let cause = [];
  let inFence = false;

  const flushCause = () => {
    if (sub === "cause") add("reasonText", caseNo, lineText(cause.join(" ").trim()));
    cause = [];
  };

  for (const line of lines) {
    if (section === "pr") {
      if (line.startsWith("```")) {
        inFence = !inFence;
        continue;
      }
      if (inFence) add("openItemsLine", "root", line);
      continue;
    }
    let m;
    if (line.startsWith("### ")) {
      flushCause();
      const h = line.slice(4).trim();
      rowIndex = 0;
      header = [];
      if (section === "case" && h === L.causeHeading) sub = "cause";
      else if (section === "case" && h === L.examinationHeading) sub = "exam";
      else if (section === "case" && h === L.historyHeading) sub = "history";
      else if (section === "coverage" && h === L.terminationHeading) sub = "term";
      else if (section === "coverage" && h === L.gapsHeading) sub = "gaps";
      else sub = null;
      continue;
    }
    if (line.startsWith("## ")) {
      flushCause();
      const h = line.slice(3).trim();
      rowIndex = 0;
      header = [];
      sub = "main";
      if (h === L.summaryHeading) section = "summary";
      else if ((m = new RegExp(`^${L.caseHeading} (\\d+)$`).exec(h))) {
        section = "case";
        caseNo = m[1];
      } else if (h === L.coverageHeading) section = "coverage";
      else if (h === L.openItemsHeading) section = "open";
      else if (h === L.prLineHeading) {
        section = "pr";
        inFence = false;
      } else section = "other";
      continue;
    }
    if (line.startsWith("# ")) continue;

    if (sub === "cause") {
      if (line.trim() !== "") cause.push(line.trim());
      continue;
    }
    if (section === "open") {
      if (line.startsWith("- ")) {
        const text = lineText(line.slice(2));
        const cm = new RegExp(`^${T.openItemCase("(\\d+)")};`).exec(text);
        if (cm) add("openItem", cm[1], text);
      }
      continue;
    }
    if (sub === "gaps" && (m = /^(\d+) unreadable gap lines$/.exec(line.trim()))) {
      add("unreadableGapLines", "root", m[1]);
      continue;
    }
    if (!line.startsWith("|")) continue;

    const raw = splitRow(line);
    const idx = rowIndex++;
    if (idx === 0) {
      header = raw.map(cellText);
      continue;
    }
    if (idx === 1 && raw.every((c) => DELIM.test(c))) continue;
    const cells = raw.map(cellText);

    if (section === "summary" && sub === "main") {
      const kind = L.summaryRows[cells[0]];
      if (kind) add(kind, "root", cells[1] ?? "");
    } else if (section === "case" && sub === "main") {
      const kind = L.caseRows[cells[0]];
      if (!kind) continue;
      const value = cells[1] ?? "";
      if (kind === "afterBreakLabel") {
        if (value === T.afterBreak) add(kind, caseNo, value);
      } else add(kind, caseNo, value);
    } else if (section === "case" && sub === "exam") {
      add("evidenceTrailItem", caseNo, cells.join(" "));
    } else if (section === "case" && sub === "history") {
      add("claimHistoryItem", caseNo, cells.join(" "));
    } else if (section === "coverage" && sub === "main") {
      for (let i = 1; i <= 4; i++) add("surfaceRowStatus", `${cells[0]}/${header[i]}`, cells[i] ?? "");
    } else if (section === "coverage" && sub === "term") {
      add("terminationStatus", cells[0], `${cells[1]}: ${cells[2]}`);
    } else if (section === "coverage" && sub === "gaps") {
      add("gapTime", cells[0], cells[1] ?? "");
      add("gapEvent", cells[0], cells[2] ?? "");
      add("gapReason", cells[0], cells[3] ?? "");
      add("gapSourceLabel", cells[0], cells[4] ?? "");
    }
  }
  flushCause();
  return out;
}

// ---- HTML extractor ----

const START_TAG = /<([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const stripTags = (s) => s.replace(/<[^>]*>/g, "");
const htmlText = (s) => normalizeNl(unescapeHtml(stripTags(s)));

/**
 * Returns a Set of factKey strings read from an HTML_Report by its data-fact and data-scope
 * attributes. A table row carries the fact: its cells are joined with one space, except a
 * terminationStatus row, whose status and positions cells are joined as "status: positions".
 */
export function extractFactsHtml(html) {
  const out = new Set();
  const src = String(html);
  START_TAG.lastIndex = 0;
  let m;
  while ((m = START_TAG.exec(src)) !== null) {
    const tag = m[1];
    const fm = /\sdata-fact="([^"]*)"/.exec(m[2]);
    if (!fm) continue;
    const sm = /\sdata-scope="([^"]*)"/.exec(m[2]);
    const kind = fm[1];
    const scope = sm ? htmlText(sm[1]) : "";
    const end = src.indexOf(`</${tag}>`, START_TAG.lastIndex);
    if (end < 0) continue;
    const inner = src.slice(START_TAG.lastIndex, end);
    let value;
    if (tag === "tr") {
      const cells = [...inner.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => htmlText(c[1]));
      value = kind === "terminationStatus" ? `${cells[1] ?? ""}: ${cells[2] ?? ""}` : cells.join(" ");
    } else {
      value = htmlText(inner);
    }
    out.add(factKey(kind, scope, value));
  }
  return out;
}
