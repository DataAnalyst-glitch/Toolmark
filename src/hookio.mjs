// Hook input and exit helpers (design: Hook entries). Writes nothing to stdout.
import fs from "node:fs";

/** Reads stdin as JSON. Returns {ok:true, payload} or {ok:false, cause}. Never throws. */
export function readPayload(fd = 0) {
  let text;
  try {
    text = fs.readFileSync(fd, "utf8");
  } catch (e) {
    return { ok: false, cause: `stdin unreadable: ${e.code ?? e.message}` };
  }
  if (text.trim() === "") return { ok: false, cause: "stdin is empty" };
  try {
    const payload = JSON.parse(text);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      return { ok: false, cause: "stdin is not a JSON object" };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, cause: "stdin is not JSON" };
  }
}

/** Sets the exit code and writes one stderr line. No process.exit, so stderr flushes. */
export function finish(code, line) {
  if (line) process.stderr.write(line + "\n");
  process.exitCode = code;
}
