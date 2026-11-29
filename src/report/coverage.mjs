// Surface_Row data, Coverage_Count and reason-code counts (design: coverage.mjs).
// Pure except loadCoverageData (one file read). Text comes from T.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { T } from "./text.mjs";
import { REASON_CODES } from "./summary.mjs";

export const SURFACES = Object.freeze(["IDE", "CLI", "sub-agent", "Web", "Crew"]);
export const STATUSES = Object.freeze([
  "Captured",
  "Not supported on surface",
  "Not configured",
  "Not observed",
  "Unknown",
]);
export const SOURCES = Object.freeze(["task hook", "tool hook", "git", "sub-agent hooks"]);

export const DEFAULT_COVERAGE_PATH = fileURLToPath(new URL("./probe-coverage.json", import.meta.url));

export class CoverageDataError extends Error {
  constructor(message, path = null) {
    super(message);
    this.name = "CoverageDataError";
    this.path = path;
  }
}

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

/** Returns the data unchanged, or throws CoverageDataError. */
export function validateCoverageData(data) {
  if (!isObj(data)) throw new CoverageDataError("coverage data is not an object");
  if (!Object.hasOwn(data, "version") || typeof data.version !== "number") {
    throw new CoverageDataError("coverage data has no version");
  }
  if (!isObj(data.surfaces)) throw new CoverageDataError("coverage data has no surfaces object");
  for (const [surface, row] of Object.entries(data.surfaces)) {
    if (!SURFACES.includes(surface)) throw new CoverageDataError(`unknown surface: ${surface}`);
    if (!isObj(row)) throw new CoverageDataError(`surface ${surface} is not an object`);
    for (const [key, value] of Object.entries(row)) {
      if (key === "sourceFile") {
        if (typeof value !== "string" || value === "") {
          throw new CoverageDataError(`surface ${surface} has an invalid sourceFile`);
        }
      } else if (SOURCES.includes(key)) {
        if (!STATUSES.includes(value)) throw new CoverageDataError(`unknown status for ${surface} ${key}`);
      } else {
        throw new CoverageDataError(`unknown capture source for ${surface}: ${key}`);
      }
    }
  }
  return data;
}

export function loadCoverageData(path = DEFAULT_COVERAGE_PATH) {
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new CoverageDataError(`coverage data could not be read: ${err.code ?? err.message}`, path);
  }
  try {
    return validateCoverageData(parsed);
  } catch (err) {
    err.path = path;
    throw err;
  }
}

/**
 * data: validated coverage data. summary: the result of summarize().
 * Returns { rows, n, m, countLine, zeroConfig, zeroConfigText, reasonCounts, noVerdict, reasonLine, otherSurfaceClaims }.
 */
export function buildCoverage(data, summary) {
  const items = summary.items;
  const bySurface = new Map(SURFACES.map((s) => [s, 0]));
  let other = 0;
  for (const it of items) {
    const s = it.claim?.surface;
    if (bySurface.has(s)) bySurface.set(s, bySurface.get(s) + 1);
    else other++;
  }

  const rows = SURFACES.map((surface) => {
    const src = data.surfaces[surface] ?? {};
    const tested = SOURCES.some((k) => Object.hasOwn(src, k));
    const sources = {};
    for (const k of SOURCES) sources[k] = Object.hasOwn(src, k) ? src[k] : T.notTested;
    return {
      surface,
      tested,
      sources,
      sourceFile: tested && src.sourceFile ? src.sourceFile : null,
      claims: bySurface.get(surface),
    };
  });

  const m = items.length;
  const hasVerdict = (it) => it.verdict !== null;
  const n = items.filter((it) => hasVerdict(it) && it.reasonCode !== "NO_VERIFIER").length;
  const zeroConfig = n === 0 && m > 0;

  const reasonCounts = Object.fromEntries(REASON_CODES.map((c) => [c, 0]));
  for (const it of items) {
    if (it.verdictWord === "UNKNOWN" && Object.hasOwn(reasonCounts, it.reasonCode)) {
      reasonCounts[it.reasonCode]++;
    }
  }
  // A Claim without a verdict is counted apart from NO_VERIFIER: no verdict has been written yet.
  const noVerdict = items.filter((it) => !hasVerdict(it)).length;

  return {
    rows,
    n,
    m,
    countLine: T.coverageLine(n, m),
    zeroConfig,
    zeroConfigText: zeroConfig ? T.zeroConfig(m) : null,
    reasonCounts,
    noVerdict,
    reasonLine: T.unknownReasons(
      reasonCounts.NO_VERIFIER,
      reasonCounts.CAPTURE_INCOMPLETE,
      reasonCounts.SURFACE_UNSUPPORTED,
      noVerdict,
    ),
    otherSurfaceClaims: other,
  };
}
