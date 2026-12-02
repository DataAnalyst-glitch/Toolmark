// Palette, contrast function and CSS generator for the report.
// Every color lives in PALETTE. Imports: none (pure).

export const PALETTE = Object.freeze({
  bg: "#1b1d20",
  panel: "#25282c",
  text: "#e8e6e1",
  muted: "#b9bcc1",
  amber: "#e0a030",
  tapeText: "#1b1d20",
  green: "#6fcf8a",
  red: "#ff8a80",
  grey: "#b9bcc1",
  stampText: "#101214",
  svgShape: "#25282c",
  svgText: "#e8e6e1",
  svgLine: "#e0a030",
  focus: "#e0a030",
  tab: "#d8c38a",
  corkBase: "#4d3822",
  corkDark: "#42301d",
  corkLight: "#503b26",
  printBg: "#ffffff",
  printText: "#111111",
  printMuted: "#444444",
  printBorder: "#111111",
});

const P = PALETTE;

// Every text/background pair that the report uses. Minimum ratio 4.5.
export const PAIRS = Object.freeze([
  { name: "body text", fg: P.text, bg: P.bg },
  { name: "muted text", fg: P.muted, bg: P.bg },
  { name: "text on panel", fg: P.text, bg: P.panel },
  { name: "muted text on panel", fg: P.muted, bg: P.panel },
  { name: "amber text", fg: P.amber, bg: P.bg },
  { name: "text on tape strip", fg: P.tapeText, bg: P.amber },
  { name: "stamp PROVEN", fg: P.stampText, bg: P.green },
  { name: "stamp NOT_PROVEN", fg: P.stampText, bg: P.amber },
  { name: "stamp CONTRADICTED", fg: P.stampText, bg: P.red },
  { name: "stamp UNKNOWN", fg: P.stampText, bg: P.grey },
  { name: "SVG text on shape", fg: P.svgText, bg: P.svgShape },
  { name: "SVG text on page", fg: P.svgText, bg: P.bg },
  { name: "SVG line on page", fg: P.svgLine, bg: P.bg },
  { name: "SVG line on shape", fg: P.svgLine, bg: P.svgShape },
  { name: "case tab text on tab", fg: P.stampText, bg: P.tab },
  { name: "SVG text on cork base", fg: P.svgText, bg: P.corkBase },
  { name: "SVG text on cork dark", fg: P.svgText, bg: P.corkDark },
  { name: "SVG text on cork light", fg: P.svgText, bg: P.corkLight },
  { name: "SVG label halo text", fg: P.svgText, bg: P.bg },
  { name: "SVG red string on cork base", fg: P.red, bg: P.corkBase },
  { name: "SVG red string on cork dark", fg: P.red, bg: P.corkDark },
  { name: "SVG red string on cork light", fg: P.red, bg: P.corkLight },
  { name: "SVG card line on cork base", fg: P.svgLine, bg: P.corkBase },
  { name: "SVG card line on cork light", fg: P.svgLine, bg: P.corkLight },
  { name: "print body text", fg: P.printText, bg: P.printBg },
  { name: "print muted text", fg: P.printMuted, bg: P.printBg },
  { name: "focus outline on page", fg: P.focus, bg: P.bg },
  { name: "focus outline on panel", fg: P.focus, bg: P.panel },
]);

function channel(v) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) throw new TypeError("expected a #rrggbb color");
  const n = parseInt(m[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

// WCAG 2.1 contrast ratio, in [1, 21], symmetric.
export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function buildCss() {
  return [
    `html{background:${P.bg};color:${P.text}}`,
    `body{margin:0;padding:16px;background:${P.bg};color:${P.text};font-family:system-ui,Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.5}`,
    `code,pre,.hash{font-family:ui-monospace,Consolas,Menlo,monospace;font-size:14px}`,
    `.case{background:${P.panel};color:${P.text};border:1px solid ${P.muted};padding:12px;margin:12px 0}`,
    `.muted{color:${P.muted}}`,
    `.tape{background:${P.amber};color:${P.tapeText};padding:4px 8px;font-size:14px}`,
    `.stamp{display:inline-block;padding:2px 8px;font-size:14px;font-weight:bold;color:${P.stampText}}`,
    `.stamp-PROVEN{background:${P.green}}`,
    `.stamp-NOT_PROVEN{background:${P.amber}}`,
    `.stamp-CONTRADICTED{background:${P.red}}`,
    `.stamp-UNKNOWN{background:${P.grey}}`,
    `svg text{fill:${P.svgText};font-size:14px}`,
    `svg rect{fill:${P.svgShape};stroke:${P.svgLine}}`,
    `svg line,svg path{stroke:${P.svgLine}}`,
    `a{color:${P.amber}}`,
    `a:focus-visible{outline:2px solid ${P.focus};outline-offset:2px}`,
    `@media print{html,body{background:${P.printBg};color:${P.printText}}`,
    `.case{background:${P.printBg};color:${P.printText};border-color:${P.printBorder}}`,
    `.muted{color:${P.printMuted}}a{color:${P.printText}}}`,
  ].join("\n");
}
