// Fixed_Text registry, segments and escape functions (design: text.mjs, escaping functions).
// Fixed_Text is never escaped. Only Ledger values ("v" segments) are redacted and escaped.
// No zero-width character, no HTML entity in Markdown output: GFM backslash escapes and code spans only.
import { redact } from "../redact.mjs";

// ---- word lists (regular expressions, never quoted words) ----
export const FORBIDDEN_WORDS = /\b(?:ready|safe|safely|pass|clear)\b/i;
export const NAMED_RESTRICTIONS =
  /\b(?:compliant|compliance|admissible|admissibility|tamper-proof|first|unique|unmatched|autopsy)\b/i;

// ---- Fixed_Text ----
export const T = Object.freeze({
  // headings (Markdown_Report layout)
  firstLine: (open, claims, n, m) =>
    open === 0
      ? `Open items: 0 of ${claims} claims. Verification coverage ${n} of ${m} tasks.`
      : `Not verified: ${open} of ${claims} claims are open items. Verification coverage ${n} of ${m} tasks.`,
  summaryHeading: "Summary",
  caseFile: "Case file",
  caseFileN: (n) => `Case file ${n}`,
  caseLabel: (n) => `Case ${n}`,
  causeOfVerdict: "Cause of verdict",
  examination: "Examination",
  claimHistory: "Claim history",
  coverageHeading: "Coverage",
  terminationHeading: "Termination status",
  gapsHeading: "Capture gaps",
  openItemsHeading: "Open items",
  notShownHeading: "What this report does not show",
  prLineHeading: "Pull request line",
  boardHeading: "Evidence board",
  boardTableHeading: "Board table",
  themeLine: "Every tick leaves a mark.",

  // table columns
  colField: "Field",
  colValue: "Value",
  colSeq: "Seq",
  colTime: "UTC time",
  colType: "Type",
  colChainCheck: "Chain check",
  colClaimId: "Claim id",
  colVerdict: "Verdict",
  colDate: "Date",
  colOrder: "Order",
  colSurface: "Surface",
  colTaskHook: "Task hook",
  colToolHook: "Tool hook",
  colGit: "Git",
  colSubAgentHooks: "Sub-agent hooks",
  colProbeFile: "Probe file",
  colClaims: "Claims",
  colStatus: "Status",
  colPositions: "Ledger positions",
  colIndex: "Index",
  colEvent: "Event",
  colReason: "Reason",
  colSource: "Source",

  // summary rows
  rowReportTime: "Report time (UTC)",
  rowLedgerChain: "Ledger chain",
  rowLedgerEntries: "Ledger entries",
  rowHeadHash: "Ledger head hash",
  rowCoverage: "Verification coverage",
  rowCoverageNote: "Coverage note",
  rowUnknownReasons: "Unknown reasons",
  rowClaims: "Claims",

  // case rows
  rowCaseNumber: "Case number",
  rowClaimId: "Claim id",
  rowSpecPath: "Spec path",
  rowTaskId: "Task id",
  rowTaskText: "Task text",
  rowVerdict: "Verdict",
  rowReasonCode: "Reason code",
  rowEvidenceIds: "Evidence ids",
  rowCommand: "Command",
  rowExitCode: "Exit code",
  rowDuration: "Duration (ms)",
  rowBaselineSha: "Baseline SHA",
  rowTreeFingerprint: "Tree fingerprint",
  rowSurface: "Surface",
  rowTestsChanged: "Tests changed",
  rowChainCheck: "Chain check",

  // states and placeholders
  noEntries: "no entries",
  chainIntact: "intact",
  chainBrokenAt: (n) => `Ledger chain broken at seq ${n}`,
  chainOk: "chain intact",
  beforeBreak: "before the break",
  afterBreak: "after the break: not trusted",
  noClaims: "no claims recorded",
  noEvidence: "no evidence exists",
  noRunRecorded: "no run recorded",
  notRecorded: "not recorded",
  noneRecorded: "none recorded",
  none: "none",
  noSnapshot: "no snapshot recorded",
  noVerdictYet: "no verdict recorded yet",
  noEarlierClaims: "no earlier claims",
  noOpenItems: "no open items",
  inferredSuffix: " (inferred)",
  observedSuffix: " (observed)",
  deletedLabel: "deleted",
  noEventRecorded: "no event recorded",
  seqList: (nums) => `seq ${nums.join(", ")}`,
  historyIntro: (n, task, spec) => `claim ${n} for task ${task} in spec ${spec}`,

  // tests changed
  testsChangedLabel: "recorded at verify time",
  testsChangedMissing: "not recorded (finding predates this field)",
  testsChangedNull: (reason) => `not determined (${reason})`,

  // coverage
  coverageLine: (n, m) => `verification coverage ${n} of ${m} tasks`,
  zeroConfig: (m) => `coverage 0 of ${m}: no verifier configured`,
  unknownReasons: (a, b, c, d) =>
    `NO_VERIFIER ${a}, CAPTURE_INCOMPLETE ${b}, SURFACE_UNSUPPORTED ${c}, no verdict yet ${d}`,
  notTested: "Not tested in this project",
  coverageNote:
    "A listed row is a record of what a probe observed, not a claim that the surface is supported.",
  statusCaptured: "Captured",
  statusNotSupported: "Not supported on surface",
  statusNotConfigured: "Not configured",
  statusNotObserved: "Not observed",
  statusUnknown: "Unknown",

  // gaps
  gapsAbsent: "no gaps.jsonl file found",
  gapsUnreadableFile: "gaps.jsonl could not be read",
  gapsSourceLabel: "from gaps.jsonl (not chain-checked)",
  unreadableGapLines: (n) => `${n} unreadable gap lines`,

  // open items
  openItemCase: (n) => `Case ${n}`,
  openItemReason: "reason",
  openItemEvidence: "evidence",
  openItemNextStep: "next step",
  openItemAllowed: "allowed by the owner for the gate; the verdict is unchanged",
  openItemsLine: (n, counts, head) =>
    `Open items before merge: ${n}  PROVEN=${counts.PROVEN} NOT_PROVEN=${counts.NOT_PROVEN} ` +
    `CONTRADICTED=${counts.CONTRADICTED} UNKNOWN=${counts.UNKNOWN}  head ${head}`,
  nextSteps: Object.freeze({
    noVerdict: "run verify",
    contradicted: "fix the failure and run verify",
    noVerifier: "add a verifier",
    surfaceUnsupported: "capture this surface or add a T-file verifier",
    captureIncomplete: "re-run verify after the next turn ends",
    notProven: "run verify",
    afterBreak: "check the ledger (`ledger-verify`) and re-run verify",
  }),

  // CLI lines
  verifyHint: (step, cmd) => `Next step: ${step}. Then run \`${cmd}\` to write the report files.`,
  verifyHintNone: (cmd) => `No open items. Run \`${cmd}\` to write the report files.`,
  nothingRun: "Nothing was run.",
  reportWrote: (md, html) => `Wrote ${md} and ${html}`,
  usage: (commands) => `commands: ${commands.join(", ")}`,

  // the "What this report does not show" bullets (Requirement 13.5)
  notShown: Object.freeze([
    "PROVEN means the owner's verifier ran and the recorded checks matched. It does not mean the work is correct.",
    "UNKNOWN means Toolmark did not have enough evidence to decide.",
    "A missing record is not a statement about the work.",
    "The Ledger check is tamper-evident only: a changed line breaks the chain, but a rewrite of the whole file with a new head hash is not detected.",
    "Store the head hash outside the workspace, for example in the pull request description.",
  ]),

  // pull request line
  prLineNote:
    "Paste this line unchanged. It is printed by `node src/cli.mjs report`.",

  // HTML report
  htmlTitle: "Toolmark case file report",
  htmlLang: "en",
  svgTitle: "Evidence tag with a fingerprint",
  svgDesc: "Decorative header picture: an evidence tag with a fingerprint.",
  tapeText: "Evidence: handle with care",
  coverageBarLabel: (n, m) => `${n} of ${m} tasks`,
  boardLeftOut: (k) => `${k} items left out of the picture; all items are in the table below`,
  boardDesc: (items, lines) => `Evidence board with ${items} items and ${lines} lines`,
  boardLineCurrent: "superseded by",
  boardLineNext: "then",
  boardStepTick: "tick",
  boardStepTestRun: "test run",
  boardStepVerdict: "verdict",
  boardStepSnapshot: "snapshot",
  boardStepSource: "claim source",
  boardStepFix: "fix",
  boardTo: " to ",
  boardStart: "start",
  boardItemSeq: (n) => `seq ${n}`,
  boardLineLabel: (step, a, b) => `${step} (seq ${a} to ${b})`,
  colLabel: "Label",
  testsChangedNote: "The test-change record does not change the Verdict.",

  // before and after (FR-21 annotation; never an input to the Verdict)
  rowBeforeAfter: "Before and after",
  baFailPass: "fails at baseline, passes now",
  baPassPass: "passes at baseline and now",
  baNotRun: (reason) => `not run: ${reason}`,
  notApplicable: "not applicable",

  // owner-held tests (FR-8 annotation; never an input to the Verdict)
  rowTestHeld: "Test held by",
  heldOwner: "checked by an owner-held test (the agent cannot edit it)",
  heldAgent: "checked by an agent-writable test",
  baReasons: Object.freeze({
    worktree_failed: "the temporary worktree could not be created",
    link_failed: "the dependency folder could not be linked",
    copy_failed: "the changed test files could not be copied",
    timeout: "the baseline run timed out",
    argv_not_allowed: "the command is not on the allowlist",
    current_not_passed: "the current run did not succeed",
    no_baseline_sha: "no baseline commit was recorded",
    run_failed: "the baseline run could not be completed",
  }),
});

// Neutral sample arguments, so tests can render every template function.
const COUNTS = Object.freeze({ PROVEN: 1, NOT_PROVEN: 1, CONTRADICTED: 1, UNKNOWN: 1 });
const SAMPLE_ARGS = {
  openItemsLine: [2, COUNTS, "abc123"],
  seqList: [[3, 7]],
  usage: null, // filled by allFixedText
  historyIntro: [1, "1.1", "spec"],
  testsChangedNull: ["reason"],
  verifyHint: ["run verify", "node src/cli.mjs report"],
  verifyHintNone: ["node src/cli.mjs report"],
  reportWrote: ["a.md", "a.html"],
  chainBrokenAt: [3],
  unknownReasons: [1, 2, 3, 4],
};

function collect(value, out) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const x of value) collect(x, out);
  else if (value && typeof value === "object") for (const k of Object.keys(value)) collect(value[k], out);
}

export function allFixedText(commands) {
  const out = [];
  for (const [name, value] of Object.entries(T)) {
    if (typeof value === "function") {
      const args = name === "usage" ? [commands] : (SAMPLE_ARGS[name] ?? [1, 2, 3]);
      out.push(value(...args));
    } else {
      collect(value, out);
    }
  }
  for (const c of commands) out.push(c);
  return out;
}

// ---- segments ----
export const f = (text) => ["f", String(text)];
export const v = (value) => ["v", String(value ?? "")];

export function normalizeNl(s) {
  return String(s).replace(/\r\n|\r|\n/g, " ");
}

const redactedValue = (value) => String(redact(value));

// Raw redacted text, no escaping, no newline change.
export function plain(segs) {
  return segs.map(([kind, text]) => (kind === "v" ? redactedValue(text) : text)).join("");
}

// One line of raw text for the plain-text Open items section.
export function oneLine(segs) {
  return segs
    .map(([kind, text]) => (kind === "v" ? normalizeNl(redactedValue(text)) : text))
    .join("");
}

// ---- escapes ----
const HTML_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => HTML_MAP[c]);
}

export function unescapeHtml(s) {
  return String(s)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

export function codeSpanMd(s, { cell = false } = {}) {
  s = String(s);
  let n = 0;
  for (const m of s.matchAll(/`+/g)) n = Math.max(n, m[0].length);
  const fence = "`".repeat(n + 1);
  let body = cell ? s.replace(/\|/g, "\\|") : s;
  const onlySpaces = /^ *$/.test(s);
  if (!onlySpaces && /^[ `]|[ `]$/.test(s)) body = ` ${body} `;
  return fence + body + fence;
}

const AUTOLINK = /https?:\/\/|www\.|mailto:|xmpp:|@/i;
const ESCAPE_CHARS = /[\\`*_#|<>[\]()&~]/;

export function escapeMd(s, { cell = false } = {}) {
  s = normalizeNl(s);
  if (s === "") return "";
  if (AUTOLINK.test(s) || /^[ \t]|[ \t]$/.test(s)) return codeSpanMd(s, { cell });
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (ESCAPE_CHARS.test(c)) out += "\\" + c;
    else if (c === ":" && /^:[A-Za-z0-9_+-]+:/.test(s.slice(i))) out += "\\:";
    else out += c;
  }
  if (/^[-+]/.test(out)) out = "\\" + out;
  else {
    const m = /^\d+(?=\.)/.exec(out);
    if (m) out = out.slice(0, m[0].length) + "\\" + out.slice(m[0].length);
  }
  return out;
}

const ASCII_PUNCT = /[!-/:-@[-`{-~]/;

export function visibleMd(md, { cell = false } = {}) {
  let s = String(md);
  if (cell) {
    let pre = "";
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "\\" && s[i + 1] === "|") {
        pre += "|";
        i++;
      } else pre += s[i];
    }
    s = pre;
  }
  let out = "";
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length && ASCII_PUNCT.test(s[i + 1])) {
      out += s[i + 1];
      i += 2;
    } else if (c === "`") {
      let k = 0;
      while (s[i + k] === "`") k++;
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
        out += "`".repeat(k);
        i += k;
      } else {
        let body = s.slice(i + k, close).replace(/\r\n|\r|\n/g, " ");
        if (body.length >= 2 && body.startsWith(" ") && body.endsWith(" ") && /[^ ]/.test(body)) {
          body = body.slice(1, -1);
        }
        out += body;
        i = close + k;
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

// target: "html", "md" (outside a table) or "mdCell" (inside a table cell)
export function renderSegs(segs, target) {
  return segs
    .map(([kind, text]) => {
      if (kind !== "v") return text;
      const value = redactedValue(text);
      if (target === "html") return escapeHtml(normalizeNl(value));
      return escapeMd(value, { cell: target === "mdCell" });
    })
    .join("");
}
