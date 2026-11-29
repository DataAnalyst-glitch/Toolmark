---
inclusion: fileMatch
fileMatchPattern: ["src/report/**", "test/report*.test.mjs", "test/*report*.test.mjs"]
---

# Report wording (Toolmark)

- Never use "ready", "safe", "safely", "pass" or "clear" as a Verdict, status, chip label, table cell or section name (Ledger-copied values keep their own wording unchanged).
- Never claim regulatory or legal standing, and never say the Ledger cannot be altered. The Ledger is tamper-evident, not tamper-proof.
- Never claim uniqueness or rank; never name another project.
- Escape every Ledger-sourced value for its target (HTML text or attribute, or Markdown with GFM backslash escapes and code spans, never zero-width characters). Never escape Fixed_Text.
- Facts from `gaps.jsonl` carry the label "from gaps.jsonl (not chain-checked)".
- Keep every color in `src/report/palette.mjs`. Every text and background pair needs a contrast ratio of at least 4.5:1. Body text and SVG text stay at least 14px. Every focus style needs an outline of at least 2px in a Palette color with a 4.5:1 ratio.
- Use the headings "Case file", "Examination" and "Cause of verdict".
- Describe the accessibility check only as "contrast checked to the AA ratio".
