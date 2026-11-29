import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { PALETTE, PAIRS, contrastRatio, buildCss } from "../src/report/palette.mjs";

const values = Object.values(PALETTE);
const css = buildCss();

test("every declared pair has contrast ratio >= 4.5", () => {
  assert.ok(PAIRS.length > 0);
  for (const p of PAIRS) {
    assert.ok(contrastRatio(p.fg, p.bg) >= 4.5, `${p.name}: ${contrastRatio(p.fg, p.bg)}`);
  }
});

test("PAIRS covers tape, four stamps, SVG, print and focus", () => {
  const names = PAIRS.map((p) => p.name).join("|");
  for (const k of ["tape", "PROVEN", "NOT_PROVEN", "CONTRADICTED", "UNKNOWN", "SVG", "print", "focus"]) {
    assert.ok(names.includes(k), k);
  }
});

test("PAIRS colors are PALETTE values", () => {
  for (const p of PAIRS) {
    assert.ok(values.includes(p.fg) && values.includes(p.bg), p.name);
  }
});

test("focus outline is >= 2px, in a Palette color, and meets 4.5", () => {
  const m = /a:focus-visible\{outline:(\d+)px solid (#[0-9a-f]{6})/.exec(css);
  assert.ok(m);
  assert.ok(Number(m[1]) >= 2);
  assert.ok(values.includes(m[2]));
  assert.ok(contrastRatio(m[2], PALETTE.bg) >= 4.5);
});

test("buildCss colors are all Palette values", () => {
  const found = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.ok(found.length > 0);
  for (const c of found) assert.ok(values.includes(c), c);
});

test("no font-size below 14px", () => {
  const sizes = [...css.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 0);
  for (const s of sizes) assert.ok(s >= 14, String(s));
  assert.match(css, /body\{[^}]*font-size:14px/);
});

test("print theme and forbidden constructs", () => {
  assert.match(css, /@media print/);
  assert.match(css, /monospace/);
  assert.doesNotMatch(css, /url\(/i);
  assert.doesNotMatch(css, /@import/i);
  assert.doesNotMatch(css, /animation/i);
  assert.doesNotMatch(css, /transition/i);
});

// Property 7: The contrast function is correct and the Palette is closed
// **Validates: Requirements 12.1, 12.2, 21.7**
const hex = fc
  .tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
  .map(([r, g, b]) => "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join(""));

test("Property 7: contrast ratio range, symmetry, anchors", () => {
  fc.assert(
    fc.property(hex, hex, (a, b) => {
      const r = contrastRatio(a, b);
      return r >= 1 && r <= 21 + 1e-9 && Math.abs(r - contrastRatio(b, a)) < 1e-12;
    }),
  );
  fc.assert(fc.property(hex, (a) => Math.abs(contrastRatio(a, a) - 1) < 1e-12));
  assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 1e-9);
  assert.ok(Math.abs(contrastRatio("#ffffff", "#000000") - 21) < 1e-9);
});

test("Property 7: every color in buildCss output is a PALETTE value", () => {
  fc.assert(
    fc.property(fc.constantFrom(...(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [])), (c) => values.includes(c)),
  );
  fc.assert(
    fc.property(fc.constantFrom(...PAIRS), (p) => contrastRatio(p.fg, p.bg) >= 4.5),
  );
});
