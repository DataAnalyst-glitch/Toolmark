// Owner-held tests: glob matching and the testHeld label (design: Owner-held tests).
// Pure. No file access, no process.

const slash = (s) => s.replace(/\\/g, "/");

/** Glob to RegExp: `**` matches anything including `/`, `*` anything except `/`, the rest is literal. */
export function compileGlob(g, win = false) {
  const src = slash(g);
  let re = "";
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === "*") {
      if (src[i + 1] === "*") {
        re += ".*";
        i++;
      } else re += "[^/]*";
    } else re += ch.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`, win ? "i" : "");
}

function cleanRel(rel) {
  let s = slash(rel);
  while (s.startsWith("./")) s = s.slice(2);
  return s;
}

export function matchesAny(rel, globs, win = false) {
  if (!Array.isArray(globs)) return false;
  const p = cleanRel(String(rel));
  return globs.some((g) => typeof g === "string" && compileGlob(g, win).test(p));
}

/** Text before the first wildcard (`*`) of a glob, with `\` read as `/`. */
export function literalPrefix(g) {
  const s = slash(String(g));
  const at = s.indexOf("*");
  return at === -1 ? s : s.slice(0, at);
}

// A glob with exactly one wildcard run, `**`, at its very end (e.g. `dir/**`).
function dirGlobPrefix(g) {
  const s = slash(g);
  if (!s.endsWith("**")) return null;
  const head = s.slice(0, -2);
  return head.includes("*") ? null : head;
}

/** "owner-held" when argv has path arguments and every one is covered, else "agent-writable". */
export function testHeld(argv, globs, win = false) {
  if (!Array.isArray(argv) || !Array.isArray(globs) || globs.length === 0) return "agent-writable";
  const args = argv
    .slice(1)
    .filter((a) => typeof a === "string" && a.length > 0 && !a.startsWith("-"))
    .map(cleanRel);
  if (args.length === 0) return "agent-writable";
  const fold = (s) => (win ? s.toLowerCase() : s);
  const covered = (a) => {
    if (a.endsWith("/")) {
      return globs.some((g) => {
        const head = typeof g === "string" ? dirGlobPrefix(g) : null;
        return head !== null && fold(a).startsWith(fold(cleanRel(head)));
      });
    }
    return matchesAny(a, globs, win);
  };
  return args.every(covered) ? "owner-held" : "agent-writable";
}
