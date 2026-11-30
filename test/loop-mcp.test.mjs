import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { appendEntry } from "../src/append.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "src");
const MCP = path.join(SRC, "mcp.mjs");
const SPEC = ".kiro/specs/s1/tasks.md";
const FAKE_TOKEN = "ghp_FAKEFAKEFAKEFAKEFAKE1234567890";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "tm-mcp-"));
const cleanup = (d) => fs.rmSync(d, { recursive: true, force: true });

/** Starts the real server, sends raw lines, returns the parsed response lines. */
function talk(root, rawLines, expected = rawLines.length) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MCP, "--root", root], { stdio: ["pipe", "pipe", "pipe"] });
    let buf = "";
    const out = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`timeout; got ${JSON.stringify(out)}`));
    }, 15000);
    child.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        out.push(JSON.parse(buf.slice(0, i)));
        buf = buf.slice(i + 1);
      }
      if (out.length >= expected) child.stdin.end();
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out);
    });
    child.stdin.write(rawLines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n") + "\n");
  });
}

const call = (id, name, args) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
const textOf = (r) => r.result.content[0].text;

function listFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(path.relative(dir, p) + ":" + fs.statSync(p).size);
    }
  };
  walk(dir);
  return out.sort();
}

function contradicted(dir, claimId, taskId, output = "assertion failed") {
  appendEntry(dir, "claim", { claimId, specPath: SPEC, taskId, taskText: `Task ${taskId}` });
  appendEntry(dir, "finding", {
    evidenceId: `e-${claimId}-run`,
    source: "independent_test_run",
    time: "2026-01-01T00:00:00.000Z",
    resource: '["node","--test","test/x.test.mjs"]',
    basis: "observed",
    explanation: "run",
    claimId,
    result: "failed",
    argv: ["node", "--test", "test/x.test.mjs"],
    exitCode: 1,
    output,
  });
  appendEntry(dir, "verdict", {
    claimId,
    taskId,
    verdict: "CONTRADICTED",
    reasonCode: "TEST_FAILED",
    reasonText: "the owner test failed",
    evidence: [`e-${claimId}-run`],
  });
}

function proven(dir, claimId, taskId) {
  appendEntry(dir, "claim", { claimId, specPath: SPEC, taskId, taskText: `Task ${taskId}` });
  appendEntry(dir, "finding", {
    evidenceId: `e-${claimId}-run`,
    source: "independent_test_run",
    time: "2026-01-01T00:01:00.000Z",
    resource: '["node","--test","test/x.test.mjs"]',
    basis: "observed",
    explanation: "run",
    claimId,
    result: "passed",
    argv: ["node", "--test", "test/x.test.mjs"],
    exitCode: 0,
    output: "ok",
  });
  appendEntry(dir, "verdict", { claimId, taskId, verdict: "PROVEN", reasonCode: null, reasonText: "the owner test passed", evidence: [`e-${claimId}-run`] });
}

test("initialize, ping and tools/list over a real child process", async () => {
  const dir = tmp();
  try {
    const [init, ping, list] = await talk(dir, [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } },
      { jsonrpc: "2.0", id: 2, method: "ping" },
      { jsonrpc: "2.0", id: 3, method: "tools/list" },
    ]);
    assert.equal(init.result.protocolVersion, "2025-03-26");
    assert.deepEqual(init.result.capabilities, { tools: {} });
    assert.equal(init.result.serverInfo.name, "toolmark");
    assert.deepEqual(ping.result, {});
    assert.deepEqual(list.result.tools.map((t) => t.name), ["toolmark_report", "toolmark_verdicts"]);
    for (const t of list.result.tools) assert.equal(t.inputSchema.additionalProperties, false);
    assert.deepEqual(list.result.tools[1].inputSchema.required, ["taskId"]);
  } finally {
    cleanup(dir);
  }
});

test("a notification gets no reply; invalid JSON, unknown method and unknown tool return errors", async () => {
  const dir = tmp();
  try {
    const res = await talk(
      dir,
      [
        { jsonrpc: "2.0", method: "notifications/initialized" },
        "{not json",
        { jsonrpc: "2.0", id: 7, method: "no/such" },
        call(8, "no_such_tool", {}),
      ],
      3,
    );
    assert.equal(res.length, 3);
    assert.equal(res[0].error.code, -32700);
    assert.equal(res[0].id, null);
    assert.equal(res[1].error.code, -32601);
    assert.equal(res[1].id, 7);
    assert.equal(res[2].error.code, -32602);
  } finally {
    cleanup(dir);
  }
});

test("both tools on a missing Ledger say so", async () => {
  const dir = tmp();
  try {
    const [rep, ver] = await talk(dir, [call(1, "toolmark_report", {}), call(2, "toolmark_verdicts", { taskId: "1" })]);
    assert.match(textOf(rep), /No Toolmark ledger found/);
    const body = JSON.parse(textOf(ver));
    assert.equal(body.chain, "no ledger");
    assert.deepEqual(body.claims, []);
    assert.deepEqual(listFiles(dir), []);
  } finally {
    cleanup(dir);
  }
});

test("bad taskId and non-string arguments return an error result and read nothing", async () => {
  const dir = tmp();
  try {
    contradicted(dir, "c-1", "1");
    const res = await talk(dir, [
      call(1, "toolmark_verdicts", { taskId: "../../etc" }),
      call(2, "toolmark_verdicts", { taskId: "1; rm" }),
      call(3, "toolmark_verdicts", { taskId: 1 }),
      call(4, "toolmark_verdicts", { taskId: "1", specPath: ["x"] }),
      call(5, "toolmark_verdicts", {}),
      call(6, "toolmark_verdicts", "oops"),
    ]);
    for (const r of res) {
      assert.equal(r.result.isError, true);
      assert.doesNotMatch(textOf(r), /c-1|CONTRADICTED/);
    }
  } finally {
    cleanup(dir);
  }
});

test("toolmark_verdicts returns the Req. 8.4 fields for a CONTRADICTED claim; report renders in memory", async () => {
  const dir = tmp();
  try {
    contradicted(dir, "c-1", "3");
    const [ver, other, rep] = await talk(dir, [
      call(1, "toolmark_verdicts", { taskId: "3" }),
      call(2, "toolmark_verdicts", { taskId: "3", specPath: "other/tasks.md" }),
      call(3, "toolmark_report", {}),
    ]);
    const body = JSON.parse(textOf(ver));
    assert.equal(body.chain, "intact");
    assert.equal(body.claims.length, 1);
    const c = body.claims[0];
    assert.equal(c.claimId, "c-1");
    assert.equal(c.specPath, SPEC);
    assert.equal(c.verdict, "CONTRADICTED");
    assert.equal(c.reasonCode, "TEST_FAILED");
    assert.equal(c.reasonText, "the owner test failed");
    assert.deepEqual(c.evidenceIds, ["e-c-1-run"]);
    assert.equal(c.evidenceId, "e-c-1-run");
    assert.deepEqual(c.argv, ["node", "--test", "test/x.test.mjs"]);
    assert.equal(c.exitCode, 1);
    assert.equal(c.output, "assertion failed");
    assert.deepEqual(JSON.parse(textOf(other)).claims, []);
    assert.match(textOf(rep), /CONTRADICTED/);
    assert.ok(!fs.existsSync(path.join(dir, ".toolmark", "report.md")));
  } finally {
    cleanup(dir);
  }
});

test("a fake token in verifier output comes back as [REDACTED]", async () => {
  const dir = tmp();
  try {
    contradicted(dir, "c-1", "2", `boom\nAuthorization: Bearer ${FAKE_TOKEN}\nvalue ${FAKE_TOKEN} end`);
    const [ver, rep] = await talk(dir, [call(1, "toolmark_verdicts", { taskId: "2" }), call(2, "toolmark_report", {})]);
    assert.ok(!textOf(ver).includes(FAKE_TOKEN));
    assert.ok(!textOf(rep).includes(FAKE_TOKEN));
    assert.match(textOf(ver), /\[REDACTED\]/);
  } finally {
    cleanup(dir);
  }
});

test("output is cut to 8000 characters plus the marker", async () => {
  const dir = tmp();
  try {
    contradicted(dir, "c-1", "2", "x".repeat(20000));
    contradicted(dir, "c-2", "5", "short");
    const [big, small] = await talk(dir, [call(1, "toolmark_verdicts", { taskId: "2" }), call(2, "toolmark_verdicts", { taskId: "5" })]);
    const out = JSON.parse(textOf(big)).claims[0].output;
    assert.equal(out, "x".repeat(8000) + "[output truncated]");
    assert.equal(JSON.parse(textOf(small)).claims[0].output, "short");
  } finally {
    cleanup(dir);
  }
});

test("closed loop: CONTRADICTED, then PROVEN after a new verdict", async () => {
  const dir = tmp();
  try {
    contradicted(dir, "c-1", "3");
    const [before] = await talk(dir, [call(1, "toolmark_verdicts", { taskId: "3" })]);
    assert.deepEqual(JSON.parse(textOf(before)).claims.map((c) => c.verdict), ["CONTRADICTED"]);
    proven(dir, "c-2", "3");
    const [after] = await talk(dir, [call(1, "toolmark_verdicts", { taskId: "3" })]);
    const claims = JSON.parse(textOf(after)).claims;
    assert.deepEqual(claims.map((c) => c.verdict), ["CONTRADICTED", "PROVEN"]);
    assert.equal(claims[1].claimId, "c-2");
    assert.equal(claims[1].output, undefined);
  } finally {
    cleanup(dir);
  }
});

test("a broken chain is stated and labelled unchecked", async () => {
  const dir = tmp();
  try {
    contradicted(dir, "c-1", "3");
    const file = path.join(dir, ".toolmark", "ledger.jsonl");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("the owner test failed", "tampered text here"));
    const [ver] = await talk(dir, [call(1, "toolmark_verdicts", { taskId: "3" })]);
    assert.match(textOf(ver), /^Chain check failed; values below are unchecked\./);
    assert.match(textOf(ver), /broken at seq/);
  } finally {
    cleanup(dir);
  }
});

test("Ledger bytes and the file list are unchanged after valid and invalid calls", async () => {
  const dir = tmp();
  try {
    contradicted(dir, "c-1", "3");
    proven(dir, "c-2", "4");
    const ledger = path.join(dir, ".toolmark", "ledger.jsonl");
    const bytes = fs.readFileSync(ledger);
    const files = listFiles(dir);
    await talk(dir, [
      call(1, "toolmark_report", {}),
      call(2, "toolmark_verdicts", { taskId: "3" }),
      call(3, "toolmark_verdicts", { taskId: "x" }),
      "garbage",
      { jsonrpc: "2.0", id: 4, method: "nope" },
    ]);
    assert.ok(fs.readFileSync(ledger).equals(bytes));
    assert.deepEqual(listFiles(dir), files);
  } finally {
    cleanup(dir);
  }
});

test("the server's import closure has no append, run, tree or child_process", () => {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(text, /node:child_process|from "child_process"/, file);
    for (const m of text.matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)) {
      const next = path.resolve(path.dirname(file), m[1]);
      assert.ok(!["append.mjs", "run.mjs", "tree.mjs"].includes(path.basename(next)), `${file} imports ${next}`);
      walk(next);
    }
  };
  walk(MCP);
  assert.ok(seen.size > 5);
});

test("registration file lists the two tools in autoApprove", () => {
  const file = path.join(HERE, "..", ".kiro", "settings", "mcp.json");
  const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
  const s = cfg.mcpServers.toolmark;
  assert.equal(s.command, "node");
  assert.deepEqual(s.args, ["src/mcp.mjs"]);
  assert.deepEqual(s.autoApprove, ["toolmark_report", "toolmark_verdicts"]);
  assert.deepEqual(Object.keys(cfg.mcpServers), ["toolmark"]);
});

// Feature: toolmark-loop, Property 7: MCP output never holds a planted secret
// **Validates: Requirements 8.4, 8.6**
test("Property 7: toolmark_verdicts output never holds a planted token and is cut at 8000 plus the marker", async () => {
  const MARK = "[output truncated]";
  const alnum = fc.stringMatching(/^[A-Za-z0-9]{30,40}$/);
  const pad = fc.stringMatching(/^[a-z \n]{0,40}$/);
  await fc.assert(
    fc.asyncProperty(
      alnum,
      pad,
      pad,
      fc.constantFrom(0, 100, 7000, 8100, 9000, 20000),
      fc.integer({ min: 0, max: 3 }),
      async (tail, before, after, padLen, form) => {
        const token = "ghp_" + tail;
        const filler = "y ".repeat(Math.ceil(padLen / 2)).slice(0, padLen);
        const planted = [`${before} ${token} ${after}`, `Authorization: Bearer ${token}`, `${token} ${token}`, `x=${token}`][form];
        // token near the start and again at the very end, so the cut cannot hide it by luck
        const output = `${planted}\n${filler}\n${token}`;
        const dir = tmp();
        try {
          contradicted(dir, "c-1", "2", output);
          const [res] = await talk(dir, [call(1, "toolmark_verdicts", { taskId: "2" })]);
          const text = textOf(res);
          assert.ok(!text.includes(tail), "token tail leaked");
          assert.ok(!text.includes(token), "token leaked");
          const out = JSON.parse(text).claims[0].output;
          if (out.endsWith(MARK)) {
            assert.equal(out.length, 8000 + MARK.length);
          } else {
            assert.ok(out.length <= 8000);
          }
          if (padLen >= 8100) assert.ok(out.endsWith(MARK), "marker missing on long output");
          if (padLen <= 100) assert.ok(!out.endsWith(MARK), "marker on short output");
        } finally {
          cleanup(dir);
        }
      },
    ),
    { numRuns: 25 },
  );
});
