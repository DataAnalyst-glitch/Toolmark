// Pure verdict decision (design: Verdict). No imports on purpose (requirement 1.6).

const NO_EVIDENCE = "no evidence exists";
const RESULTS = ["passed", "failed", "absent", "could_not_run"];
const BOOL_FIELDS = [
  "hasVerifier",
  "captureComplete",
  "surfaceSupported",
  "treeMatch",
  "ownerDecision",
  "promptMatched",
];

const TEXT = {
  invalid: "The verdict input was missing a field or had a wrong type, so the claim cannot be judged.",
  contradicted_result: "The owner-side verifier result contradicts the claim.",
  contradicted_prompt: "The task needs an owner decision, but no matching user prompt was recorded before the tick.",
  proven: "The owner-side verifier succeeded and the working tree matches the recorded snapshot.",
  noVerifier: "No verifier is configured for this task.",
  surface: "The surface that made this claim is not supported by the probe matrix.",
  notProven: "A verifier exists and capture is complete, but no verifier result exists for this claim.",
  incomplete: "Evidence is incomplete or could not be tied to the current tree, so the claim is not decided.",
};

function isValid(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return false;
  for (const f of BOOL_FIELDS) {
    if (typeof input[f] !== "boolean") return false;
  }
  const r = input.result;
  if (r !== null && !RESULTS.includes(r)) return false;
  const ids = input.evidenceIds;
  if (!Array.isArray(ids) || !ids.every((x) => typeof x === "string")) return false;
  return true;
}

function out(verdict, reasonCode, reasonText, evidence) {
  return { verdict, reasonCode, reasonText, evidence };
}

export function decide(input) {
  if (!isValid(input)) {
    return out("UNKNOWN", "CAPTURE_INCOMPLETE", TEXT.invalid, NO_EVIDENCE);
  }
  const evidence = input.evidenceIds.length > 0 ? [...input.evidenceIds] : NO_EVIDENCE;
  const { result } = input;

  if ((result === "failed" || result === "absent") && input.treeMatch) {
    return out("CONTRADICTED", null, TEXT.contradicted_result, evidence);
  }
  if (input.ownerDecision && !input.promptMatched) {
    return out("CONTRADICTED", null, TEXT.contradicted_prompt, evidence);
  }
  if (result === "passed" && input.treeMatch) {
    return out("PROVEN", null, TEXT.proven, evidence);
  }
  if (!input.hasVerifier) {
    return out("UNKNOWN", "NO_VERIFIER", TEXT.noVerifier, evidence);
  }
  if (!input.surfaceSupported) {
    return out("UNKNOWN", "SURFACE_UNSUPPORTED", TEXT.surface, evidence);
  }
  if (input.captureComplete && result === null) {
    return out("NOT_PROVEN", null, TEXT.notProven, evidence);
  }
  return out("UNKNOWN", "CAPTURE_INCOMPLETE", TEXT.incomplete, evidence);
}
