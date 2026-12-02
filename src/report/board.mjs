// Evidence board (design: Evidence board layout algorithm). Pure. Built only from Ledger entries
// and Fixed_Text. Static positions, no script, no animation, no external reference.
// Every color is a PALETTE value. Labels are segment lists: Fixed_Text plus escaped Ledger values.
import { PALETTE as P } from "./palette.mjs";
import { T, f, v, renderSegs, plain } from "./text.mjs";
import { VERDICTS } from "./summary.mjs";

export const BOARD_CAP = 60;
const CARD_W = 120;
const CARD_H = 44;
const CHAR_W = 8; // fixed estimate: 8 px per character at 14px font
const LABEL_H = 14;
const GAP_PAD = 24;
const GAP_MIN = 40;
const GAP_Y = 110;
const MARGIN = 30;
const NOTE_H = 28;

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function stepSegs(from, to, toEntry) {
  switch (to.type) {
    case "claim":
      if (from.type === "hook_event") return [f(T.boardStepTick)];
      break;
    case "finding":
      return [f(T.boardStepTestRun)];
    case "verdict": {
      const word = toEntry?.payload?.verdict;
      return VERDICTS.includes(word) ? [f(`${T.boardStepVerdict} ${word}`)] : [f(T.boardStepVerdict)];
    }
    case "claim_source":
      return [f(T.boardStepSource)];
    case "tree_snapshot":
      return [f(T.boardStepSnapshot)];
    default:
  }
  return [v(from.type), f(T.boardTo), v(to.type)];
}

const withNumbers = (segs, a, b) => [...segs, f(T.boardLineLabel("", a, b))];

/**
 * cases: Report_Model cases. entries: positioned Ledger entries ({ pos, ts, type, payload }).
 * Returns { items, lines, shown, shownLines, truncatedCount, tableRows, width, height }.
 */
export function layoutBoard(cases, entries = []) {
  const byPos = new Map(entries.map((e) => [e.pos, e]));
  const seen = new Map();
  const add = (pos, ts, type, claimId) => {
    const key = `${pos}\u0000${type}`;
    if (!seen.has(key)) seen.set(key, { pos, ts, type, claimId });
  };
  const claimEntry = (id) => entries.find((e) => e.type === "claim" && e.payload?.claimId === id);
  const lastVerdict = (id) => {
    let r = null;
    for (const e of entries) if (e.type === "verdict" && e.payload?.claimId === id) r = e;
    return r;
  };

  for (const c of cases) {
    for (const t of c.evidenceTrail) add(t.pos, t.ts, t.type, c.claimId);
    for (const h of c.claimHistory) {
      const ce = claimEntry(h.claimId);
      if (ce) add(ce.pos, ce.ts, "claim", h.claimId);
      const ve = lastVerdict(h.claimId);
      if (ve) add(ve.pos, ve.ts, "verdict", h.claimId);
    }
  }

  const items = [...seen.values()].sort((a, b) => a.pos - b.pos || byText(a.type, b.type));
  const lanes = new Map();
  const byLane = new Map();
  items.forEach((it, rank) => {
    if (!lanes.has(it.claimId)) lanes.set(it.claimId, lanes.size);
    it.lane = lanes.get(it.claimId);
    it.rank = rank;
    if (!byLane.has(it.claimId)) byLane.set(it.claimId, []);
    const list = byLane.get(it.claimId);
    it.col = list.length; // column = position inside its own lane
    list.push(it);
    it.y = MARGIN + it.lane * GAP_Y;
  });
  const lines = [];
  for (const list of byLane.values()) {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      lines.push({ from: a, to: b, labelSegs: withNumbers(stepSegs(a, b, byPos.get(b.pos)), a.pos, b.pos) });
    }
  }
  // Superseded_Claim to Current_Claim: last item of each earlier lane to the first of the next one.
  for (const c of cases) {
    const chain = [...c.claimHistory.map((h) => ({ id: h.claimId, verdict: h.verdict })), { id: c.claimId, verdict: null }];
    for (let i = 1; i < chain.length; i++) {
      const prevList = byLane.get(chain[i - 1].id);
      const nextList = byLane.get(chain[i].id);
      if (!prevList || !nextList) continue;
      const a = prevList[prevList.length - 1];
      const b = nextList[0];
      const step = chain[i - 1].verdict === "CONTRADICTED" ? T.boardStepFix : T.boardLineCurrent;
      lines.push({ from: a, to: b, labelSegs: withNumbers([f(step)], a.pos, b.pos) });
    }
  }
  lines.sort((a, b) => a.to.pos - b.to.pos || a.from.pos - b.from.pos);

  const incoming = new Map();
  for (const ln of lines) if (!incoming.has(ln.to)) incoming.set(ln.to, ln.labelSegs);
  const tableRows = items.map((it) => ({
    pos: it.pos,
    ts: it.ts,
    type: it.type,
    claimId: it.claimId,
    labelSegs: incoming.get(it) ?? [f(T.boardStart)],
  }));

  const shown = items.slice(0, BOARD_CAP);
  const shownSet = new Set(shown);
  const shownLines = lines.filter((l) => shownSet.has(l.from) && shownSet.has(l.to));
  const truncatedCount = items.length - shown.length;
  const laneCount = shown.reduce((m, it) => Math.max(m, it.lane + 1), 0);
  // Gap between column k and k+1 fits the longest same-lane label between them.
  const labelW = (ln) => plain(ln.labelSegs).length * CHAR_W;
  const maxCol = items.reduce((m, it) => Math.max(m, it.col), 0);
  const gaps = Array.from({ length: maxCol + 1 }, () => GAP_MIN);
  for (const ln of shownLines) {
    if (ln.from.lane === ln.to.lane) gaps[ln.from.col] = Math.max(gaps[ln.from.col], labelW(ln) + GAP_PAD);
  }
  const colX = [MARGIN];
  for (let k = 1; k <= maxCol; k++) colX.push(colX[k - 1] + CARD_W + gaps[k - 1]);
  for (const it of items) it.x = colX[it.col];
  const shownMaxCol = shown.reduce((m, it) => Math.max(m, it.col), 0);
  const crossMax = shownLines.reduce((m, ln) => (ln.from.lane === ln.to.lane ? m : Math.max(m, labelW(ln))), 0);
  const width = shown.length === 0 ? 2 * MARGIN : Math.max(colX[shownMaxCol] + CARD_W + MARGIN, crossMax + 2 * MARGIN);
  const height = 2 * MARGIN + Math.max(laneCount, 1) * GAP_Y + (truncatedCount > 0 ? NOTE_H : 0);
  // Label boxes (x center, baseline y, width). Cross-lane labels move into the gap between rows when a card is in the way.
  const hitsCard = (cx, base, w) =>
    shown.some((it) => cx - w / 2 < it.x + CARD_W && cx + w / 2 > it.x && base - LABEL_H < it.y + CARD_H && base + 4 > it.y);
  for (const ln of shownLines) {
    const w = labelW(ln);
    if (ln.from.lane === ln.to.lane) {
      ln.x1 = ln.from.x + CARD_W;
      ln.y1 = ln.from.y + CARD_H / 2;
      ln.x2 = ln.to.x;
      ln.y2 = ln.to.y + CARD_H / 2;
    } else {
      const down = ln.to.lane > ln.from.lane;
      ln.x1 = ln.from.x + CARD_W / 2;
      ln.y1 = ln.from.y + (down ? CARD_H : 0);
      ln.x2 = ln.to.x + CARD_W / 2;
      ln.y2 = ln.to.y + (down ? 0 : CARD_H);
    }
    ln.labelW = w;
    ln.lx = Math.round(Math.min(Math.max((ln.x1 + ln.x2) / 2, w / 2 + 4), Math.max(width - w / 2 - 4, w / 2 + 4)));
    ln.ly = Math.round((ln.y1 + ln.y2) / 2) - 6;
    if (ln.from.lane !== ln.to.lane && hitsCard(ln.lx, ln.ly, w)) {
      let best = null;
      for (let r = 0; r < laneCount; r++) {
        const base = MARGIN + r * GAP_Y + CARD_H + 30;
        if (best === null || Math.abs(base - ln.ly) < Math.abs(best - ln.ly)) best = base;
      }
      if (best !== null) ln.ly = best;
    }
  }
  return { items, lines, shown, shownLines, truncatedCount, tableRows, width, height };
}

const h = (segs) => renderSegs(segs, "html");

/** One static inline SVG. Colors come from PALETTE only. */
export function renderBoardSvg(layout) {
  const { shown, shownLines, truncatedCount, width, height } = layout;
  const desc =
    T.boardDesc(shown.length, shownLines.length) + (truncatedCount > 0 ? `. ${T.boardLeftOut(truncatedCount)}` : "");
  const out = [
    `<svg role="img" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<title>${T.boardHeading}</title>`,
    `<desc>${desc}</desc>`,
  ];
  for (const it of shown) {
    out.push(
      `<rect x="${it.x}" y="${it.y}" width="${CARD_W}" height="${CARD_H}" fill="${P.svgShape}" stroke="${P.svgLine}" stroke-width="2"/>`,
      `<text x="${it.x + 8}" y="${it.y + 18}" fill="${P.svgText}">${T.boardItemSeq(it.pos)}</text>`,
      `<text x="${it.x + 8}" y="${it.y + 36}" fill="${P.svgText}">${h([v(it.type)])}</text>`,
    );
  }
  for (const ln of shownLines) {
    out.push(
      `<line class="string" x1="${ln.x1}" y1="${ln.y1}" x2="${ln.x2}" y2="${ln.y2}" stroke="${P.red}" stroke-width="2"/>`,
    );
  }
  for (const ln of shownLines) {
    out.push(
      `<text x="${ln.lx}" y="${ln.ly}" text-anchor="middle" fill="${P.svgText}" stroke="${P.bg}" stroke-width="4" paint-order="stroke">${h(ln.labelSegs)}</text>`,
    );
  }
  if (truncatedCount > 0) {
    out.push(`<text x="${MARGIN}" y="${height - 8}" fill="${P.svgText}">${T.boardLeftOut(truncatedCount)}</text>`);
  }
  out.push("</svg>");
  return out.join("\n");
}
