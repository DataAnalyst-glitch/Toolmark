// Toolmark probe gate: blocks or fails a task hook only when a marker file exists.
// Markers live in .toolmark-probe/: block-pre (PreTaskExec exits 2), fail-post (PostTaskExec exits 1).
import fs from "node:fs";
import path from "node:path";

const label = process.argv[2] || "";
const rules = {
  PreTaskExec: { marker: "block-pre", code: 2, msg: "probe-gate: PreTaskExec blocked by marker block-pre" },
  PostTaskExec: { marker: "fail-post", code: 1, msg: "probe-gate: PostTaskExec failed by marker fail-post" },
};
let done = false;
function finish() {
  if (done) return;
  done = true;
  const r = rules[label];
  if (r && fs.existsSync(path.join(process.cwd(), ".toolmark-probe", r.marker))) {
    process.stderr.write(r.msg + "\n");
    process.exit(r.code);
  }
  process.exit(0);
}
process.stdin.setEncoding("utf8");
process.stdin.on("data", () => {});
process.stdin.on("end", finish);
setTimeout(finish, 3000);