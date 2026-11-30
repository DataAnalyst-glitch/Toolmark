import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { appendEntry, readLines } from "../src/append.mjs";
import { runVerify } from "../src/cli.mjs";
import { parseEntry } from "../src/ledger.mjs";
import { fingerprint, headSha } from "../src/tree.mjs";
import { buildModel } from "../src/report/model.mjs";
import { renderMarkdown } from "../src/report/markdown.mjs";
import { renderHtml } from "../src/report/html.mjs";
import { extractFactsMd, extractFactsHtml, factKey, FACTS } from "../src/report/facts.mjs";
import { openItemsLine } from "../src/report/summary.mjs";
import { T, FORBIDDEN_WORDS, NAMED_RESTRICTIONS } from "../src/report/text.mjs";

const git = (dir, ...args) => {
  const r = spawnSync("git", args, { cwd: dir, shell: false, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
};
const noBaseline = async () => ({ beforeAfter: "not_run", beforeAfterReason: "run_failed" });

/** Temp repo: claim 1 (T-test on owner/a.mjs), claim 2 (T-test on src/b.mjs), claim 3 (T-file), claim 4 (no verifier). */
function setup(ownerTests) {
  const dir = mkdtempSync(join(tmpdir(), "tm-th-repo-"));
  const out = mkdtempSync(join(tmpdir(), "tm-th-cfg-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "t@example.invalid");
  git(dir, "config", "user.name", "tester");
  git(dir, "config", "commit.gpgsign", "false");
  mkdirSync(join(dir, "owner"));
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "owner", "a.mjs"), "process.exit(0);\n");
  writeFileSync(join(dir, "src", "b.mjs"), "process.exit(0);\n");
  writeFileSync(join(dir, "readme.txt"), "fake\n");
  git(dir, "add", ".");
  git(dir, "commit", "-q", "-m", "init");
  const a = ["node", "owner/a.mjs"];
  const b = ["node", "src/b.mjs"];
  const configPath = join(out, "config.json");
  writeFileSync(
    configPath,
    JSON.stringify({
      version: 1,
      timeoutSeconds: 30,
      allowlist: [a, b],
      ...(ownerTests ? { ownerTests } : {}),
      tasks: {
        1: { type: "T-test", argv: a, passExitCode: 0 },
        2: { type: "T-test", argv: b, passExitCode: 0 },
        3: { type: "T-file", path: "readme.txt" },
      },
    }),
  );
  const hook = appendEntry(dir, "hook_event", { event_name: "PostToolUse" });
  const sha = headSha(dir);
  for (const taskId of ["1", "2", "3", "4"]) {
    appendEntry(dir, "claim", {
      claimId: `c-${hook.seq}-${taskId}`,
      specPath: ".kiro/specs/s/tasks.md",
      taskId,
      taskText: `task ${taskId}`,
      time: new Date().toISOString(),
      baselineSha: sha,
      surface: "CLI",
      surfaceBasis: "inferred",
      tickSource: "task_update_hook",
      sources: ["task_update_hook"],
      seqAtTick: hook.seq,
    });
  }
  appendEntry(dir, "tree_snapshot", { fingerprint: fingerprint(dir) });
  return { dir, out, configPath };
}

async function verified(ownerTests) {
  const s = setup(ownerTests);
  const code = await runVerify({
    root: s.dir,
    configPath: s.configPath,
    stdin: Readable.from(["YES\n"]),
    isTTY: true,
    baselineRun: noBaseline,
    write: () => {},
  });
  assert.equal(code, 0);
  const entries = readLines(s.dir).map(parseEntry);
  return { ...s, entries, lines: readLines(s.dir) };
}
const cleanup = (s) => {
  rmSync(s.dir, { recursive: true, force: true });
  rmSync(s.out, { recursive: true, force: true });
};
const findingFor = (entries, n) => entries.find((e) => e.type === "finding" && e.payload.claimId.endsWith(`-${n}`))?.payload;
const verdictsOf = (entries) => entries.filter((e) => e.type === "verdict").map((e) => [e.payload.taskId, e.payload.verdict, e.payload.reasonCode]);

test("testHeld: owner-held, agent-writable and absent cases", async () => {
  const s = await verified(["owner/**"]);
  try {
    assert.equal(findingFor(s.entries, 1).testHeld, "owner-held");
    assert.equal(findingFor(s.entries, 2).testHeld, "agent-writable");
    assert.equal(Object.hasOwn(findingFor(s.entries, 3), "testHeld"), false, "T-file has none");
    assert.equal(findingFor(s.entries, 4), undefined, "no verifier, no finding");
  } finally {
    cleanup(s);
  }
});

test("without ownerTests every T-test is agent-writable", async () => {
  const s = await verified(undefined);
  try {
    assert.equal(findingFor(s.entries, 1).testHeld, "agent-writable");
    assert.equal(findingFor(s.entries, 2).testHeld, "agent-writable");
  } finally {
    cleanup(s);
  }
});

test("the Verdict is identical for every testHeld value", async () => {
  const a = await verified(["owner/**"]);
  const b = await verified(undefined);
  try {
    assert.deepEqual(verdictsOf(a.entries), verdictsOf(b.entries));
  } finally {
    cleanup(a);
    cleanup(b);
  }
});

test("both reports carry the same testHeld fact; counts and PR line unchanged", async () => {
  const a = await verified(["owner/**"]);
  const b = await verified(undefined);
  try {
    const ma = buildModel(a.lines, null, null);
    const mb = buildModel(b.lines, null, null);
    const md = renderMarkdown(ma);
    const html = renderHtml(ma);
    const fm = extractFactsMd(md);
    const fh = extractFactsHtml(html);
    const held = [...fm].filter((k) => k.startsWith("testHeld\u0000"));
    assert.equal(held.length, 4, "one fact per case");
    assert.deepEqual(held.sort(), [...fh].filter((k) => k.startsWith("testHeld\u0000")).sort());
    const texts = new Set(held.map((k) => k.split("\u0000")[2]));
    assert.deepEqual([...texts].sort(), [T.heldAgent, T.heldOwner, T.notApplicable].sort());
    assert.ok(md.includes(T.rowTestHeld));
    assert.deepEqual(ma.summary.counts, mb.summary.counts);
    assert.equal(ma.summary.n, mb.summary.n);
    assert.equal(openItemsLine(ma.summary, "h"), openItemsLine(mb.summary, "h"));
  } finally {
    cleanup(a);
    cleanup(b);
  }
});

test("FACTS lists testHeld and the owner-held case 1 shows its text", async () => {
  const s = await verified(["owner/**"]);
  try {
    assert.ok(FACTS.includes("testHeld"));
    assert.ok(extractFactsMd(renderMarkdown(buildModel(s.lines, null, null))).has(factKey("testHeld", "1", T.heldOwner)));
  } finally {
    cleanup(s);
  }
});

test("new Fixed_Text has no forbidden word", () => {
  for (const s of [T.rowTestHeld, T.heldOwner, T.heldAgent]) {
    assert.ok(!FORBIDDEN_WORDS.test(s), s);
    assert.ok(!NAMED_RESTRICTIONS.test(s), s);
  }
});
