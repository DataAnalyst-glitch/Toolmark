import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { buildEntry, serializeEntry, GENESIS } from "../src/ledger.mjs";
import { buildModel } from "../src/report/model.mjs";
import { renderMarkdown } from "../src/report/markdown.mjs";
import { renderHtml } from "../src/report/html.mjs";
import { extractFactsMd, extractFactsHtml } from "../src/report/facts.mjs";
import { parseGaps } from "../src/report/gaps.mjs";
import { PALETTE } from "../src/report/palette.mjs";
import { T, FORBIDDEN_WORDS, NAMED_RESTRICTIONS, escapeHtml, plain, v } from "../src/report/text.mjs";
import { ledgerLines, brokenLedger, gapLines, opArb, buildLines, awfulString } from "./report-arbitraries.mjs";

const BASE = Date.UTC(2026, 10, 30, 0, 0, 0);
const tsAt = (pos) => new Date(BASE + pos * 1000).toISOString();
function mk(rows) {
  let prev = GENESIS;
  return rows.map((r, i) => {
    const e = buildEntry(i + 1, tsAt(i + 1), r.type, r.payload, prev);
    prev = e.hash;
    return serializeEntry(e);
  });
}
const SPEC = ".kiro/specs/demo/tasks.md";
const claim = (id, taskId, extra = {}) => ({
  type: "claim",
  payload: { claimId: id, specPath: SPEC, taskId, taskText: `task ${taskId}`, surface: "IDE", surfaceBasis: "observed", baselineSha: "abc123", seqAtTick: 0, ...extra },
});
const finding = (id) => ({
  type: "finding",
  payload: { evidenceId: `e-${id}`, claimId: id, argv: ["node", "--test"], exitCode: 1, durationMs: 9, testsChanged: [{ status: "M", path: "test/a.test.mjs" }] },
});
const verdict = (id, word, evidence, extra = {}) => ({
  type: "verdict",
  payload: { claimId: id, verdict: word, reasonCode: null, reasonText: `why ${word}`, evidence, ...extra },
});

const FIXTURE = [
  claim("c1", "1"),
  finding("c1"),
  verdict("c1", "PROVEN", ["e-c1"]),
  claim("c2", "2"),
  verdict("c2", "NOT_PROVEN", "no evidence exists"),
  claim("c3", "3"),
  finding("c3"),
  verdict("c3", "CONTRADICTED", ["e-c3"]),
  claim("c4", "4"),
  verdict("c4", "UNKNOWN", "no evidence exists", { reasonCode: "NO_VERIFIER" }),
  claim("c5", "3"), // supersedes c3
  claim("c6", "6"),
  finding("c6"),
  verdict("c6", "CONTRADICTED", ["e-c6"]),
  { type: "tree_snapshot", payload: { fingerprint: "f".repeat(40) } },
];

const modelOf = (rows, gaps = null) => buildModel(mk(rows), null, gaps);
const htmlOf = (rows, gaps = null) => renderHtml(modelOf(rows, gaps));
const styleOf = (html) => /<style>([\s\S]*?)<\/style>/.exec(html)[1];
const PALETTE_VALUES = new Set(Object.values(PALETTE).map((c) => c.toLowerCase()));
const startTags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];

// ---- example tests ----

test("the file has none of the banned constructs", () => {
  const html = htmlOf(FIXTURE);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<link/i);
  assert.doesNotMatch(html, /@import/);
  assert.doesNotMatch(html, /url\(/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /\/\//);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /@font-face|@keyframes|animation|transition/);
  assert.doesNotMatch(html, /autopsy/i);
  assert.ok(!html.includes("\r"));
});

test("a task text of <script>alert(1)</script> is shown as characters", () => {
  const html = htmlOf([claim("c1", "1", { taskText: "<script>alert(1)</script>" })]);
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.doesNotMatch(html, /<script/i);
});

test("each Verdict stamp has its word as text and a different border style", () => {
  const html = htmlOf(FIXTURE);
  const stamps = [...html.matchAll(/class="stamp stamp-(\w+)" data-fact="verdict" data-scope="\d+">(\w+)<\/span>/g)];
  assert.ok(stamps.length >= 4);
  for (const [, cls, word] of stamps) assert.equal(cls, word);
  assert.deepEqual([...new Set(stamps.map((s) => s[2]))].sort(), ["CONTRADICTED", "NOT_PROVEN", "PROVEN", "UNKNOWN"]);
  const styles = ["PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN"].map(
    (w) => new RegExp(`\\.stamp-${w}\\{border-style:(\\w+)\\}`).exec(styleOf(html))[1],
  );
  assert.equal(new Set(styles).size, 4);
});

test("every color in the CSS and the SVG is a Palette color", () => {
  const html = htmlOf(FIXTURE);
  const found = html.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.ok(found.length > 0);
  for (const c of found) assert.ok(PALETTE_VALUES.has(c.toLowerCase()), c);
  for (const m of html.matchAll(/\b(?:fill|stroke)="([^"]*)"/g)) assert.ok(PALETTE_VALUES.has(m[1].toLowerCase()), m[1]);
  for (const m of styleOf(html).matchAll(/(?:color|background|fill|stroke)\s*:\s*([^;}]+)/g)) {
    assert.ok(PALETTE_VALUES.has(m[1].trim().toLowerCase()), m[1]);
  }
});

test("no font-size below 14px", () => {
  const html = htmlOf(FIXTURE);
  const sizes = [...html.matchAll(/font-size\s*[:=]\s*"?([\d.]+)([a-z%]*)/g)];
  assert.ok(sizes.length > 0);
  for (const [, n, unit] of sizes) {
    assert.equal(unit, "px");
    assert.ok(Number(n) >= 14, `${n}${unit}`);
  }
});

test("link focus rule is present even with no link; print block present", () => {
  const html = htmlOf(FIXTURE);
  assert.doesNotMatch(html, /<a[\s>]/);
  const m = /a:focus-visible\{[^}]*outline:\s*(\d+)px solid (#[0-9a-fA-F]{6})/.exec(html);
  assert.ok(m, "focus rule");
  assert.ok(Number(m[1]) >= 2);
  assert.ok(PALETTE_VALUES.has(m[2].toLowerCase()));
  assert.ok(html.includes("@media print"));
});

test("document shape: lang, title, headings, one header svg, one tape strip, theme line", () => {
  const html = htmlOf(FIXTURE);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>[^<]+<\/title>/);
  const header = /<header>([\s\S]*?)<\/header>/.exec(html)[1];
  assert.equal((header.match(/<svg/g) ?? []).length, 1);
  assert.match(header, /<title>[^<]+<\/title><desc>/);
  assert.ok(header.includes("Every tick leaves a mark."));
  assert.equal((html.match(/class="tape"/g) ?? []).length, 1);
  assert.equal((html.match(/<h1>/g) ?? []).length, 1);
  assert.ok(html.includes("<h2>Case file 1</h2>"));
  assert.ok(html.includes("<h3>Examination</h3>"));
  assert.ok(html.includes("<h3>Cause of verdict</h3>"));
  const levels = [...html.matchAll(/<h([1-6])>/g)].map((m) => Number(m[1]));
  for (let i = 1; i < levels.length; i++) assert.ok(levels[i] <= levels[i - 1] + 1);
  const order = ["Summary", "Case file 1", "Evidence board", "Coverage", "Open items", "What this report does not show", "Pull request line"];
  const at = order.map((h) => html.indexOf(`<h2>${h}</h2>`));
  assert.ok(at.every((i) => i >= 0));
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  assert.match(html, /<span>\d+ of 5 tasks<\/span>/);
});

test("board holds the item and line counts; the table has a row for every item", () => {
  const model = modelOf(FIXTURE);
  const html = renderHtml(model);
  const b = model.board;
  const svg = /<svg role="img" width="\d+" height="\d+" viewBox[^>]*>\n<title>Evidence board<\/title>[\s\S]*?<\/svg>/.exec(html)[0];
  assert.equal((svg.match(/<rect /g) ?? []).length, b.shown.length);
  assert.equal((svg.match(/<line /g) ?? []).length, b.shownLines.length);
  assert.ok(svg.includes(`<desc>${T.boardDesc(b.shown.length, b.shownLines.length)}</desc>`));
  assert.equal((html.match(/class="board-row"/g) ?? []).length, b.items.length);
  assert.ok(b.shownLines.length > 0);
  // the superseded claim c3 is joined to its current claim c5 by a labelled line
  assert.ok(b.lines.some((l) => plain(l.labelSegs).startsWith("fix (seq")));
});

test("a 70-entry Ledger shows 60 items plus the left-out text with 70 table rows", () => {
  const ops = [{ kind: "claim", specPath: ".kiro/specs/a/tasks.md", taskId: "1" }];
  for (let i = 0; i < 69; i++) ops.push({ kind: "verdict", ref: 0, choice: 0 });
  const html = renderHtml(buildModel(buildLines(ops), null, null));
  assert.equal((html.match(/<rect /g) ?? []).length, 60);
  assert.ok(html.includes(T.boardLeftOut(10)));
  assert.equal((html.match(/class="board-row"/g) ?? []).length, 70);
});

test("no claims: cards, board and table are omitted and the text says so", () => {
  const html = renderHtml(buildModel([], null, null));
  assert.ok(html.includes("no claims recorded"));
  assert.doesNotMatch(html, /class="case"|class="board-row"|<h2>Evidence board/);
  assert.equal((html.match(/<svg/g) ?? []).length, 1);
});

test("gaps: absent, unreadable file and records are shown with the trust label", () => {
  assert.ok(htmlOf(FIXTURE).includes("no gaps.jsonl file found"));
  assert.ok(renderHtml(buildModel(mk(FIXTURE), null, parseGaps(null, { unreadableFile: true }))).includes("gaps.jsonl could not be read"));
  const gaps = parseGaps([JSON.stringify({ ts: "2026-11-30T00:00:00.000Z", event_name: "Stop", reason: "EEXIST" }), "junk"]);
  const html = htmlOf(FIXTURE, gaps);
  assert.ok(html.includes("from gaps.jsonl (not chain-checked)"));
  assert.ok(html.includes('data-fact="unreadableGapLines" data-scope="root">1</span> unreadable gap lines'));
});

test("extractFactsHtml tags the Markdown fact set and nothing else", () => {
  const model = modelOf(FIXTURE);
  const html = extractFactsHtml(renderHtml(model));
  const md = extractFactsMd(renderMarkdown(model));
  assert.deepEqual([...html].sort(), [...md].sort());
  const kinds = new Set([...html].map((k) => k.split("\u0000")[0]));
  assert.ok(!kinds.has("taskId") && !kinds.has("taskText"));
  const heads = [...html].filter((k) => k.startsWith("headHash\u0000"));
  assert.equal(heads.length, 1);
  const cov = [...html].filter((k) => k.startsWith("surfaceRowStatus\u0000"));
  assert.equal(cov.length, 20);
});

// ---- property tests ----

// Property 14 (task 10.2)
test("Property 14: the board shows only Ledger-derived or Fixed_Text values and respects the 60-item cap", () => {
  fc.assert(
    fc.property(fc.array(opArb, { maxLength: 130 }).map(buildLines), (lines) => {
      const model = buildModel(lines, null, null);
      const html = renderHtml(model);
      if (model.cases.length === 0) {
        assert.equal(model.board, null);
        return;
      }
      const entries = lines.map((l, i) => ({ pos: i + 1, ...JSON.parse(l) }));
      const curIds = new Set(model.cases.map((c) => c.claimId));
      const histIds = new Set(model.cases.flatMap((c) => c.claimHistory.map((h) => h.claimId)));
      const lastVerdictPos = new Map();
      for (const e of entries) if (e.type === "verdict") lastVerdictPos.set(e.payload.claimId, e.pos);
      const expected = new Set();
      for (const e of entries) {
        const id = e.payload?.claimId;
        if (e.type === "claim" && (curIds.has(id) || histIds.has(id))) expected.add(e.pos);
        if (e.type === "verdict" && (curIds.has(id) || (histIds.has(id) && lastVerdictPos.get(id) === e.pos))) expected.add(e.pos);
      }
      const b = model.board;
      assert.deepEqual(b.items.map((i) => i.pos), [...expected].sort((a, c) => a - c));
      assert.equal(b.shown.length, Math.min(60, expected.size));
      assert.deepEqual(b.shown.map((i) => i.pos), b.items.slice(0, 60).map((i) => i.pos));
      assert.equal(b.truncatedCount, Math.max(0, expected.size - 60));
      assert.equal((html.match(/class="board-row"/g) ?? []).length, expected.size);
      assert.equal(html.includes(T.boardLeftOut(b.truncatedCount)), b.truncatedCount > 0);
      if (b.truncatedCount === 0) assert.ok(!/items left out of the picture/.test(html));

      // every table row traces to a Ledger entry
      for (const r of b.tableRows) {
        const e = entries[r.pos - 1];
        assert.equal(r.ts, e.ts);
        assert.equal(r.type, e.type);
      }
      // every SVG text is a sequence label, a Ledger type name, a line label or the left-out sentence
      const svg = /<svg role="img" width="\d+" height="\d+" viewBox[^>]*>\n<title>Evidence board<\/title>[\s\S]*?<\/svg>/.exec(html)[0];
      const texts = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
      const types = new Set(entries.map((e) => e.type));
      const labelRe = /^(?:tick|test run|verdict(?: [A-Z_]+)?|claim source|snapshot|fix|superseded by|[a-z_]+ to [a-z_]+) \(seq (\d+) to (\d+)\)$/;
      for (const t of texts) {
        const seq = /^seq (\d+)$/.exec(t);
        if (seq) {
          assert.ok(expected.has(Number(seq[1])));
        } else if (types.has(t) || t === T.boardLeftOut(b.truncatedCount)) {
          // fine
        } else {
          const lm = labelRe.exec(t);
          assert.ok(lm, `unexpected svg text: ${t}`);
          assert.ok(expected.has(Number(lm[1])) && expected.has(Number(lm[2])));
        }
      }
    }),
    { numRuns: 60 },
  );
});

const gapsArb = fc.option(gapLines.map((l) => parseGaps(l)), { nil: null });

// Property 1 (task 10.3)
test("Property 1: Markdown and HTML carry the same fact set", () => {
  fc.assert(
    fc.property(fc.oneof(ledgerLines, brokenLedger.map((b) => b.lines)), gapsArb, (lines, gaps) => {
      const model = buildModel(lines, null, gaps);
      const md = [...extractFactsMd(renderMarkdown(model))].sort();
      const html = [...extractFactsHtml(renderHtml(model))].sort();
      assert.deepEqual(html, md);
      assert.ok(md.some((k) => k.startsWith("headHash\u0000")));
    }),
    { numRuns: 100 },
  );
});

// Property 2 (task 10.4)
test("Property 2: no forbidden wording in either file; a forbidden word in a Ledger value is kept", () => {
  fc.assert(
    fc.property(fc.oneof(ledgerLines, brokenLedger.map((b) => b.lines)), gapsArb, (lines, gaps) => {
      const model = buildModel(lines, null, gaps);
      for (const out of [renderHtml(model), renderMarkdown(model)]) {
        assert.doesNotMatch(out, FORBIDDEN_WORDS);
        assert.doesNotMatch(out, NAMED_RESTRICTIONS);
      }
    }),
    { numRuns: 60 },
  );
  const html = htmlOf([
    claim("c1", "1", { taskText: "safe pass clear ready first unique" }),
    verdict("c1", "UNKNOWN", "no evidence exists", { reasonCode: "NO_VERIFIER", reasonText: "clear and safe" }),
  ]);
  assert.ok(html.includes("safe pass clear ready first unique"));
  assert.ok(html.includes("clear and safe"));
});

// ---- board layout and header mark (PRD v1.21, D1b) ----
const boardSvgOf = (html) => /<svg role="img" width="\d+" height="\d+" viewBox[^>]*>\n<title>Evidence board<\/title>[\s\S]*?<\/svg>/.exec(html)[0];
const unescapeText = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
test("no board label box overlaps a card box (8 px per character estimate)", () => {
  const svg = boardSvgOf(htmlOf(FIXTURE));
  const cards = [...svg.matchAll(/<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => ({
    x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]),
  }));
  const labels = [...svg.matchAll(/<text x="(-?[\d.]+)" y="(-?[\d.]+)" text-anchor="middle"[^>]*>([^<]*)<\/text>/g)].map((m) => ({
    cx: Number(m[1]), base: Number(m[2]), w: unescapeText(m[3]).length * 8,
  }));
  assert.ok(cards.length > 0 && labels.length > 0);
  const width = Number(/<svg role="img" width="(\d+)"/.exec(svg)[1]);
  for (const l of labels) {
    const box = { x0: l.cx - l.w / 2, x1: l.cx + l.w / 2, y0: l.base - 14, y1: l.base + 4 };
    assert.ok(box.x0 >= 0 && box.x1 <= width, `label inside the picture: ${l.cx}`);
    for (const c of cards) {
      const overlap = box.x0 < c.x + c.w && box.x1 > c.x && box.y0 < c.y + c.h && box.y1 > c.y;
      assert.ok(!overlap, `label at ${l.cx},${l.base} overlaps card at ${c.x},${c.y}`);
    }
  }
});
test("the demo board is at most 1240 px wide, has a label halo, and no extra rect or line", () => {
  const demo = readFileSync(new URL("./fixtures/report-ledger.jsonl", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l !== "");
  const html = renderHtml(buildModel(demo, null, null));
  const svg = boardSvgOf(html);
  const width = Number(/<svg role="img" width="(\d+)"/.exec(svg)[1]);
  assert.ok(width <= 1240, `width ${width}`);
  const labels = svg.match(/<text [^>]*text-anchor="middle"[^>]*>/g) ?? [];
  assert.ok(labels.length > 0);
  for (const t of labels) assert.ok(t.includes(`stroke="${PALETTE.bg}" stroke-width="4" paint-order="stroke"`), t);
  assert.ok(styleOf(html).includes(".board svg{max-width:100%;height:auto}"));
});
test("the header svg has no rect and no line", () => {
  const header = /<header>([\s\S]*?)<\/header>/.exec(htmlOf(FIXTURE))[1];
  const svg = /<svg[\s\S]*?<\/svg>/.exec(header)[0];
  assert.doesNotMatch(svg, /<rect[\s>]/);
  assert.doesNotMatch(svg, /<line[\s>]/);
  assert.ok(/<path /.test(svg) && /<circle /.test(svg) && /<ellipse /.test(svg));
});
const ALLOWED_TAGS = new Set([
  "html", "head", "meta", "title", "style", "body", "header", "svg", "desc", "circle", "ellipse", "p", "div", "main",
  "h1", "h2", "h3", "progress", "span", "table", "thead", "tbody", "tr", "th", "td", "section", "ul", "li", "pre",
  "line", "text", "rect", "path",
]);

// Property 4 (task 10.5)
test("Property 4: no executable or external content for any Ledger value", () => {
  const record = (a, b) => JSON.stringify({ ts: "2026-11-30T00:00:00.000Z", event_name: a, reason: b });
  fc.assert(
    fc.property(fc.array(awfulString, { minLength: 12, maxLength: 12 }), (s) => {
      const rows = [
        { type: "claim", payload: { claimId: s[0], specPath: s[1], taskId: s[2], taskText: s[3], surface: s[4], surfaceBasis: "inferred", baselineSha: s[5], seqAtTick: 0 } },
        { type: "finding", payload: { evidenceId: s[6], claimId: s[0], argv: [s[7]], exitCode: 1, durationMs: 2, testsChanged: [{ status: "M", path: s[8] }] } },
        { type: "verdict", payload: { claimId: s[0], verdict: "CONTRADICTED", reasonCode: null, reasonText: s[9], evidence: [s[6]] } },
        { type: "tree_snapshot", payload: { fingerprint: "fp" + s[10] } },
      ];
      const html = renderHtml(buildModel(mk(rows), null, parseGaps([record(s[10], s[11])])));
      assert.doesNotMatch(html, /<script/i);
      const style = styleOf(html);
      assert.doesNotMatch(style, /url\(|@import|https?:|\/\//);
      assert.equal(style, styleOf(htmlOf([])), "no Ledger value reaches the CSS");
      assert.equal((html.match(/<style>/g) ?? []).length, 1);
      for (const tag of startTags(html)) {
        const name = /^<([a-zA-Z0-9]+)/.exec(tag)[1].toLowerCase();
        assert.ok(ALLOWED_TAGS.has(name), `element ${name}`);
        const bare = tag.replace(/"[^"]*"/g, '""');
        assert.match(bare, /^<[a-zA-Z0-9]+(?:\s[a-zA-Z][\w:-]*="")*\s*\/?>$/, tag);
        for (const a of bare.matchAll(/\s([a-zA-Z][\w:-]*)=""/g)) {
          assert.doesNotMatch(a[1], /^on/i);
          assert.doesNotMatch(a[1], /^(?:href|src|action|formaction|srcset|poster|xlink:href)$/i);
        }
      }
      // the values are present, escaped
      for (const x of [s[3], s[9]]) assert.ok(html.includes(escapeHtml(plain([v(x)]).replace(/\r\n|\r|\n/g, " "))));
    }),
    { numRuns: 80 },
  );
});

// Property 7, generated-HTML half (task 10.6)
test("Property 7: every color in the generated HTML is a Palette color", () => {
  fc.assert(
    fc.property(fc.oneof(ledgerLines, brokenLedger.map((b) => b.lines)), (lines) => {
      const html = renderHtml(buildModel(lines, null, null));
      for (const c of html.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []) assert.ok(PALETTE_VALUES.has(c.toLowerCase()), c);
      for (const m of html.matchAll(/\b(?:fill|stroke|stop-color|color)="([^"]*)"/g)) {
        assert.ok(PALETTE_VALUES.has(m[1].toLowerCase()), m[1]);
      }
      for (const m of styleOf(html).matchAll(/(?:color|background|fill|stroke)\s*:\s*([^;}]+)/g)) {
        assert.ok(PALETTE_VALUES.has(m[1].trim().toLowerCase()), m[1]);
      }
      assert.doesNotMatch(html, /\b(?:rgb|rgba|hsl|hsla)\(/);
    }),
    { numRuns: 60 },
  );
});
