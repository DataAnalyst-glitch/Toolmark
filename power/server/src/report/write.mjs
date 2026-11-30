// LF check and atomic file write (design: write.mjs). Imports: node built-ins only.
import { closeSync, fsyncSync, mkdirSync, openSync, renameSync, unlinkSync, writeSync } from "node:fs";
import { dirname, basename, join } from "node:path";

export class WriteError extends Error {
  constructor(path, code) {
    super(`could not write ${path} (${code})`);
    this.name = "WriteError";
    this.path = path;
    this.code = code;
  }
}

/** Throws when the text holds a carriage return. */
export function assertLf(text) {
  if (typeof text !== "string") throw new TypeError("report text must be a string");
  if (text.includes("\r")) throw new Error("report text contains a CR character");
  return text;
}

function tempName(path, n) {
  return join(dirname(path), `.${basename(path)}.${process.pid}.${n}.tmp`);
}

/**
 * files: [{ path, content }]. Every content is checked for LF first. Each file is written to a
 * temp file in its own directory, fsynced, then renamed over the target. On any failure the
 * temp files are deleted, the failing target is left unchanged, and a WriteError is thrown.
 */
export function writeFilesAtomic(files) {
  for (const file of files) assertLf(file.content);
  const temps = [];
  try {
    files.forEach((file, i) => {
      try {
        mkdirSync(dirname(file.path), { recursive: true });
        const tmp = tempName(file.path, i);
        temps.push(tmp);
        const fd = openSync(tmp, "w");
        try {
          writeSync(fd, file.content, null, "utf8");
          fsyncSync(fd);
        } finally {
          closeSync(fd);
        }
      } catch (err) {
        throw new WriteError(file.path, err.code ?? "ERROR");
      }
    });
    files.forEach((file, i) => {
      try {
        renameSync(temps[i], file.path);
        temps[i] = null;
      } catch (err) {
        throw new WriteError(file.path, err.code ?? "ERROR");
      }
    });
  } finally {
    for (const tmp of temps) {
      if (tmp === null) continue;
      try {
        unlinkSync(tmp);
      } catch {
        // already gone
      }
    }
  }
}
