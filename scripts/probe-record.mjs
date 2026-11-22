// Toolmark probe recorder. Appends one JSON line per hook event to .toolmark-probe/events.jsonl.
// It only records; it never blocks (always exit 0). Probe use only, in a test workspace.
import fs from "node:fs";
import path from "node:path";

const label = process.argv[2] || "unknown";
let raw = "";
let done = false;

function finish() {
  if (done) return;
  done = true;
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { unparsed: raw.slice(0, 2000) }; }
  const s = JSON.stringify(data);
  const rec = {
    ts: new Date().toISOString(),
    label,
    cwd: process.cwd(),
    keys: data && typeof data === "object" ? Object.keys(data) : [],
    env_names: Object.keys(process.env).filter((k) => /KIRO|SANDBOX/i.test(k)),
    user_prompt_env: Boolean(process.env.USER_PROMPT),
    data: s && s.length > 3000 ? { truncated: true, head: s.slice(0, 3000) } : data,
  };
  try {
    const dir = path.join(process.cwd(), ".toolmark-probe");
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, "events.jsonl"), JSON.stringify(rec) + "\n");
  } catch (e) {
    process.stderr.write("probe-record write failed: " + e.message + "\n");
  }
  process.exit(0);
}

process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => { raw += c; });
process.stdin.on("end", finish);
setTimeout(finish, 3000);