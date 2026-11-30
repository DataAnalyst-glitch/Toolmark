// Read-only MCP server (design: MCP server). Newline-delimited JSON-RPC 2.0 over stdio.
// Reads the Ledger only. Writes no file, runs no process; stdout carries JSON-RPC lines only.
import path from "node:path";
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import { readLedgerLines, readGapsText } from "./ledger-read.mjs";
import { parseEntry, verifyChain } from "./ledger.mjs";
import { redact } from "./redact.mjs";
import { buildModel } from "./report/model.mjs";
import { renderMarkdown } from "./report/markdown.mjs";
import { loadCoverageData } from "./report/coverage.mjs";
import { parseGaps } from "./report/gaps.mjs";

const TASK_ID = /^\d+(\.\d+)*$/;
const OUTPUT_LIMIT = 8000;
const TRUNCATED = "[output truncated]";
const MAX_CLAIMS = 20;
const NO_LEDGER = "No Toolmark ledger found at .toolmark/ledger.jsonl. Ask the owner to run the collector and verify.";

export const TOOLS = [
  {
    name: "toolmark_report",
    description: "Read-only. Returns the Toolmark Markdown report rendered in memory from the current Ledger.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "toolmark_verdicts",
    description:
      "Read-only. Returns the verdict, reason and evidence ids of the claims for one task id. For a CONTRADICTED claim it also returns the verifier command, exit code and output.",
    inputSchema: {
      type: "object",
      properties: {
        taskId: { type: "string", pattern: "^\\d+(\\.\\d+)*$" },
        specPath: { type: "string" },
      },
      required: ["taskId"],
      additionalProperties: false,
    },
  },
];

const textResult = (text, isError = false) => ({ content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });

function readGaps(root) {
  try {
    const text = readGapsText(root);
    return text === null ? parseGaps(null) : parseGaps(text.split("\n"));
  } catch {
    return parseGaps(null, { unreadableFile: true });
  }
}

export function toolReport(root) {
  const lines = readLedgerLines(root);
  if (lines.length === 0) return textResult(NO_LEDGER);
  const model = buildModel(lines, loadCoverageData(), readGaps(root));
  return textResult(redact(renderMarkdown(model)));
}

export function toolVerdicts(root, args) {
  const a = args === undefined || args === null ? {} : args;
  if (typeof a !== "object" || Array.isArray(a)) return textResult("arguments must be an object", true);
  if (typeof a.taskId !== "string" || !TASK_ID.test(a.taskId)) {
    return textResult("taskId must be a string like 1 or 1.2", true);
  }
  if (a.specPath !== undefined && typeof a.specPath !== "string") return textResult("specPath must be a string", true);

  const lines = readLedgerLines(root);
  if (lines.length === 0) return textResult(JSON.stringify({ chain: "no ledger", note: NO_LEDGER, claims: [] }));
  const chain = verifyChain(lines);
  const entries = [];
  for (const l of lines) {
    try {
      entries.push(parseEntry(l));
    } catch {
      break;
    }
  }
  const latest = new Map();
  for (const e of entries) {
    if (e.type === "verdict" && (!latest.has(e.payload.claimId) || e.seq > latest.get(e.payload.claimId).seq)) {
      latest.set(e.payload.claimId, e);
    }
  }
  const matching = entries
    .filter((e) => e.type === "claim" && e.payload.taskId === a.taskId && (a.specPath === undefined || e.payload.specPath === a.specPath))
    .slice(-MAX_CLAIMS);

  const claims = matching.map((c) => {
    const v = latest.get(c.payload.claimId)?.payload ?? null;
    const evidenceIds = v && Array.isArray(v.evidence) ? v.evidence.map(String) : [];
    const out = {
      claimId: c.payload.claimId,
      specPath: c.payload.specPath,
      verdict: v ? v.verdict : null,
      reasonCode: v ? (v.reasonCode ?? null) : null,
      reasonText: v ? (v.reasonText ?? null) : null,
      evidenceIds,
    };
    if (v && v.verdict === "CONTRADICTED") {
      const f = entries.find((e) => e.type === "finding" && evidenceIds.includes(e.payload.evidenceId));
      if (f) {
        out.evidenceId = f.payload.evidenceId;
        out.argv = f.payload.argv ?? null;
        out.resource = f.payload.resource ?? null;
        out.exitCode = f.payload.exitCode ?? null;
        out.output = f.payload.output ?? null;
      }
    }
    return out;
  });

  const body = redact({ chain: chain.intact ? "intact" : `broken at seq ${chain.firstBrokenSeq}`, claims });
  for (const c of body.claims) {
    if (typeof c.output === "string" && c.output.length > OUTPUT_LIMIT) c.output = c.output.slice(0, OUTPUT_LIMIT) + TRUNCATED;
  }
  const json = JSON.stringify(body, null, 2);
  return textResult(chain.intact ? json : `Chain check failed; values below are unchecked.\n${json}`);
}

const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
const rpcResult = (id, result) => ({ jsonrpc: "2.0", id, result });

/** Returns a response object, or null for a notification. */
export function handleMessage(msg, ctx) {
  if (msg === null || typeof msg !== "object" || Array.isArray(msg) || typeof msg.method !== "string") {
    return rpcError(msg && typeof msg === "object" && "id" in msg ? msg.id : null, -32600, "Invalid Request");
  }
  if (!("id" in msg) || msg.id === undefined) return null;
  const { id, method } = msg;
  switch (method) {
    case "initialize":
      return rpcResult(id, {
        protocolVersion: typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "toolmark", version: "0.1.0" },
      });
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: TOOLS });
    case "tools/call": {
      const name = msg.params?.name;
      try {
        if (name === "toolmark_report") return rpcResult(id, toolReport(ctx.root));
        if (name === "toolmark_verdicts") return rpcResult(id, toolVerdicts(ctx.root, msg.params?.arguments));
      } catch (e) {
        return rpcResult(id, textResult(`tool failed: ${e?.message ?? "error"}`, true));
      }
      return rpcError(id, -32602, "Unknown tool");
    }
    default:
      return rpcError(id, -32601, "Method not found");
  }
}

export function resolveRoot(argv, env, cwd) {
  const i = argv.indexOf("--root");
  if (i >= 0 && typeof argv[i + 1] === "string") return path.resolve(argv[i + 1]);
  if (env.TOOLMARK_ROOT) return path.resolve(env.TOOLMARK_ROOT);
  return cwd;
}

function run() {
  const ctx = { root: resolveRoot(process.argv.slice(2), process.env, process.cwd()) };
  const rl = readline.createInterface({ input: process.stdin });
  rl.on("line", (line) => {
    if (line.trim() === "") return;
    let res;
    try {
      res = handleMessage(JSON.parse(line), ctx);
    } catch (e) {
      res = e instanceof SyntaxError ? rpcError(null, -32700, "Parse error") : rpcError(null, -32603, "Internal error");
      if (!(e instanceof SyntaxError)) process.stderr.write(`toolmark mcp: ${e?.message ?? "error"}\n`);
    }
    if (res) process.stdout.write(JSON.stringify(res) + "\n");
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) run();
