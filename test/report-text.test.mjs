import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { COMMANDS } from "../src/commands.mjs";
import {
  T, f, v, plain, renderSegs, oneLine, escapeHtml, unescapeHtml, escapeMd, codeSpanMd,
  visibleMd, normalizeNl, allFixedText, FORBIDDEN_WORDS, NAMED_RESTRICTIONS,
} from "../src/report/text.mjs";

test("COMMANDS lists the five owner commands", () => {
  assert.deepEqual([...COMMANDS], ["verify", "ledger-verify", "head", "report", "allow", "init"]);
  assert.ok(Object.isFrozen(T));
});

test("Fixed_Text has no forbidden state word and no named restriction", () => {
  const all = allFixedText(COMMANDS);
  assert.ok(all.length > 50);
  for (const s of all) {
    assert.doesNotMatch(s, FORBIDDEN_WORDS, s);
    assert.doesNotMatch(s, NAMED_RESTRICTIONS, s);
  }
});

test("word lists catch the words (so the scan above is not empty)", () => {
  for (const w of ["ready", "Safe", "safely", "PASS", "clear", "compliant", "compliance",
    "admissible", "admissibility", "tamper-proof", "first", "unique", "unmatched", "autopsy"]) {
    assert.ok(FORBIDDEN_WORDS.test(w) || NAMED_RESTRICTIONS.test(w), w);
  }
  assert.doesNotMatch("cleared passport", FORBIDDEN_WORDS);
});

test("Fixed_Text has no angle bracket, no zero-width character, no entity", () => {
  for (const s of allFixedText(COMMANDS)) {
    assert.doesNotMatch(s, /[<>]/, s);
    assert.doesNotMatch(s, /[\u200B-\u200D\u2060\uFEFF]/, s);
    assert.doesNotMatch(s, /&(?:[a-z]+|#\d+);/i, s);
  }
});

test("escapeHtml escapes a script tag and round-trips", () => {
  const out = escapeHtml("<script>alert(1)</script>");
  assert.equal(out, "&lt;script&gt;alert(1)&lt;/script&gt;");
  assert.equal(unescapeHtml(out), "<script>alert(1)</script>");
  assert.equal(escapeHtml(`a"b'c&d`), "a&quot;b&#39;c&amp;d");
  assert.equal(unescapeHtml(escapeHtml("&lt;")), "&lt;");
});

test("escapeMd: one example per rule", () => {
  // URL and @ -> code span
  assert.equal(escapeMd("see https://example.test/x"), "`see https://example.test/x`");
  assert.equal(escapeMd("a@b"), "`a@b`");
  // leading space -> code span with one pad space
  assert.equal(escapeMd(" x"), "`  x `");
  // backtick run -> longer fence
  assert.equal(codeSpanMd("a``b"), "```a``b```");
  assert.equal(escapeMd("a`b"), "a\\`b");
  // pipe in a cell
  assert.equal(escapeMd("a|b", { cell: true }), "a\\|b");
  assert.equal(codeSpanMd("a|b", { cell: true }), "`a\\|b`");
  // leading list markers
  assert.equal(escapeMd("- item"), "\\- item");
  assert.equal(escapeMd("1. item"), "1\\. item");
  assert.equal(escapeMd("# head"), "\\# head");
  // entity text stays literal
  assert.equal(escapeMd("&lt;"), "\\&lt;");
  assert.equal(visibleMd("\\&lt;"), "&lt;");
  // angle brackets, newlines
  assert.equal(escapeMd("<b>"), "\\<b\\>");
  assert.equal(escapeMd("a\r\nb"), "a b");
  assert.equal(escapeMd(""), "");
});

test("renderSegs redacts and escapes only value segments", () => {
  const segs = [f("Verdict <x> | "), v("<b>|a"), f(" end")];
  assert.equal(renderSegs(segs, "html"), "Verdict <x> | &lt;b&gt;|a end");
  assert.equal(renderSegs(segs, "mdCell"), "Verdict <x> | \\<b\\>\\|a end");
  assert.equal(plain(segs), "Verdict <x> | <b>|a end");
  assert.equal(oneLine([f("a "), v("x\ny")]), "a x y");
  assert.equal(renderSegs([v("[REDACTED]")], "html"), "[REDACTED]".replace(/[<>]/g, ""));
  const secret = renderSegs([v("token=ghp_abcdefghijklmnopqrstuvwxyz0123456789")], "md");
  assert.doesNotMatch(secret, /abcdefghijklmnopqrstuvwxyz0123456789/);
});

// ---- Property 8 ----
const PIECES = ["\n", "\r\n", "|", "`", "``", "<", ">", "&lt;", "http://x.test", "www.x", "@", "#", "- ", "1.",
  "1)", " ", "\t", "\\", "*", "_", "[", "]", "(", ")", "~", ":smile:", "+", "a", "Z", "0"];
const awful = fc
  .array(fc.oneof(fc.constantFrom(...PIECES), fc.string({ unit: "binary", maxLength: 6 })), { maxLength: 12 })
  .map((a) => a.join(""));

// Remove code spans and backslash pairs the way a GFM scan would, return what is left.
function bareText(md) {
  let out = "";
  for (let i = 0; i < md.length; ) {
    const c = md[i];
    if (c === "\\" && i + 1 < md.length) i += 2;
    else if (c === "`") {
      let k = 0;
      while (md[i + k] === "`") k++;
      let j = i + k;
      let close = -1;
      while (j < md.length) {
        if (md[j] === "`") {
          let r = 0;
          while (md[j + r] === "`") r++;
          if (r === k) { close = j; break; }
          j += r;
        } else j++;
      }
      if (close < 0) { out += "`".repeat(k); i += k; } else i = close + k;
    } else { out += c; i++; }
  }
  return out;
}

test("Property 8: Markdown escaping round-trips to the visible text and never lets a Ledger value change the layout", () => {
  // **Validates: Requirements 6.4, 9.6, 21.10**
  fc.assert(
    fc.property(awful, fc.boolean(), (s, cell) => {
      const md = escapeMd(s, { cell });
      // round trip
      assert.equal(visibleMd(md, { cell }), normalizeNl(s));
      // no raw newline, no zero-width character
      assert.doesNotMatch(md, /[\r\n]/);
      assert.doesNotMatch(md, /[\u200B-\u200D\u2060\uFEFF]/);
      // no raw HTML: every < and > is escaped or inside a code span
      assert.doesNotMatch(bareText(md), /[<>]/);
      // cannot start a heading, list item, quote or fence after "- " or at line start
      assert.doesNotMatch(md, /^(?:[-+*#>]|\d{1,9}[.)]|~~~)/);
      assert.doesNotMatch(md, /^ {4}/);
      if (cell) {
        // no unescaped pipe: removing "\|" pairs left to right leaves no pipe
        let rest = "";
        for (let i = 0; i < md.length; i++) {
          if (md[i] === "\\" && md[i + 1] === "|") i++;
          else rest += md[i];
        }
        assert.doesNotMatch(rest, /\|/);
      }
      // a value placed after "- " adds no second list marker
      assert.equal(("- " + md).match(/^- /g).length, 1);
      assert.doesNotMatch(md, /^[-+*] /);
    }),
    { numRuns: 500 },
  );
});

test("Property 8 (ordinary strings): round trip for arbitrary Unicode text", () => {
  // **Validates: Requirements 6.4, 9.6, 21.10**
  fc.assert(
    fc.property(fc.string({ unit: "binary", maxLength: 40 }), fc.boolean(), (s, cell) => {
      assert.equal(visibleMd(escapeMd(s, { cell }), { cell }), normalizeNl(s));
    }),
    { numRuns: 500 },
  );
});
