// Reading .toolmark/gaps.jsonl (design: gaps.mjs). Pure: the caller reads the file.
// The file is not chain-checked, so a record is only ever used to add doubt.
import { v } from "./text.mjs";

const TS_SHAPE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function parseLine(raw) {
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    return null;
  }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return null;
  const { ts, event_name: eventName, reason } = obj;
  if (typeof ts !== "string" || !TS_SHAPE.test(ts)) return null;
  if (typeof eventName !== "string" || typeof reason !== "string") return null;
  return { ts, eventName, reason };
}

/**
 * lines: array of strings, or null/undefined for a missing file.
 * options.unreadableFile: the file exists but could not be read.
 * Returns { present, records, unreadable } (plus unreadableFile: true when asked).
 */
export function parseGaps(lines, options) {
  try {
    if (options && options.unreadableFile === true) {
      return { present: true, records: [], unreadable: 0, unreadableFile: true };
    }
    if (!Array.isArray(lines)) return { present: false, records: [], unreadable: 0 };
    const records = [];
    let unreadable = 0;
    for (const item of lines) {
      let line = typeof item === "string" ? item : String(item);
      line = line.replace(/\r+$/, "");
      if (line.trim() === "") continue;
      const rec = parseLine(line);
      if (rec === null) {
        unreadable++;
        continue;
      }
      records.push({
        index: records.length + 1,
        ts: v(rec.ts),
        rawTs: rec.ts,
        event_name: v(rec.eventName),
        reason: v(rec.reason),
      });
    }
    return { present: true, records, unreadable };
  } catch {
    return { present: true, records: [], unreadable: 0, unreadableFile: true };
  }
}
