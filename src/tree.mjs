import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalize, sha256Hex } from "./canon.mjs";

/** Run git with an argv array, no shell. Returns stdout (Buffer) or null on any failure. */
function git(root, args) {
  try {
    const r = spawnSync("git", args, {
      cwd: root,
      shell: false,
      windowsHide: true,
      maxBuffer: 256 * 1024 * 1024,
    });
    if (r.error || r.status !== 0) return null;
    return r.stdout;
  } catch {
    return null;
  }
}

function splitZ(buf) {
  return buf.toString("utf8").split("\0").filter((s) => s.length > 0);
}

const norm = (p) => p.replace(/\\/g, "/");

function excluded(p) {
  return (
    p === ".toolmark" ||
    p.startsWith(".toolmark/") ||
    /^\.kiro\/specs\/[^/]+\/tasks\.md$/.test(p) ||
    /^\.kiro\/specs\/[^/]+\/tasks\.meta\.json$/.test(p)
  );
}

function untrackedFiles(root) {
  const out = git(root, ["ls-files", "--others", "--exclude-standard", "-z"]);
  return out === null ? null : splitZ(out).map(norm);
}

/** HEAD commit sha, or null when git fails. */
export function headSha(root) {
  const out = git(root, ["rev-parse", "HEAD"]);
  if (out === null) return null;
  const s = out.toString("utf8").trim();
  return /^[0-9a-f]{40,64}$/.test(s) ? s : null;
}

/**
 * Changes between `sha` and the working tree.
 * Returns { tracked: [{status, path}], untracked: [path] } or null on git failure.
 * status is a single letter: A, M, D, T, U, ...
 */
export function changedSince(root, sha) {
  if (typeof sha !== "string" || sha.length === 0 || sha.startsWith("-")) return null;
  const diff = git(root, ["diff", "--name-status", "--no-renames", "-z", sha, "--"]);
  if (diff === null) return null;
  const parts = splitZ(diff);
  const tracked = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    tracked.push({ status: parts[i][0], path: norm(parts[i + 1]) });
  }
  const untracked = untrackedFiles(root);
  if (untracked === null) return null;
  return { tracked, untracked };
}

function fileHash(root, rel) {
  try {
    return createHash("sha256").update(readFileSync(join(root, rel))).digest("hex");
  } catch {
    return null;
  }
}

/**
 * Content-based working-tree fingerprint, independent of HEAD. Hashes
 * [path, sha256-or-null] for tracked + untracked files (excluded() applied).
 * A tracked file deleted from disk keeps hash null. Null when git fails.
 */
export function fingerprint(root) {
  const tracked = git(root, ["ls-files", "-z"]);
  if (tracked === null) return null;
  const untracked = untrackedFiles(root);
  if (untracked === null) return null;
  const paths = [...new Set([...splitZ(tracked).map(norm), ...untracked])]
    .filter((p) => !excluded(p))
    .sort();
  const files = paths.map((p) => [p, fileHash(root, p)]);
  return sha256Hex(canonicalize({ files }));
}