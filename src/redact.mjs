// Redactor: removes secret values before data enters the ledger.
// Pure, idempotent, recursive, does not mutate input. No dependencies.

const MARK = "[REDACTED]";
const SECRET_WORDS = "secret|token|password|passwd|api[_-]?key|authorization|credential";
const SECRET_KEY = new RegExp(SECRET_WORDS, "i");
const CRED_LOCATION_KEY = /^credential[_-]?locations?$/i;
const LOCATION_FIELDS = ["path", "kind", "exists", "mode"];

const PEM = /-----BEGIN ([A-Z ]*)PRIVATE KEY-----[\s\S]*?-----END \1PRIVATE KEY-----/g;
const AWS_KEY = /AKIA[0-9A-Z]{16}/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+\/=-]+/gi;
const KEY_VALUE = new RegExp(
  `([A-Za-z0-9_.-]*(?:${SECRET_WORDS})[A-Za-z0-9_.-]*)=("[^"]*"|'[^']*'|\\S+)`,
  "gi",
);

function redactString(s) {
  return s
    .replace(PEM, MARK)
    .replace(AWS_KEY, MARK)
    .replace(BEARER, `Bearer ${MARK}`)
    .replace(KEY_VALUE, `$1=${MARK}`);
}

function isObject(v) {
  return v !== null && typeof v === "object";
}

// Credential location: keep only path, kind, exists, mode (never contents).
function pickLocation(v) {
  const out = {};
  if (!isObject(v) || Array.isArray(v)) return out;
  for (const k of LOCATION_FIELDS) {
    if (!(k in v)) continue;
    const x = v[k];
    out[k] = typeof x === "string" ? redactString(x) : typeof x === "boolean" || typeof x === "number" ? x : null;
  }
  return out;
}

function isLocationObject(v) {
  return (
    isObject(v) &&
    !Array.isArray(v) &&
    typeof v.path === "string" &&
    typeof v.kind === "string" &&
    /credential/i.test(v.kind)
  );
}

export function redact(value) {
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.map(redact);
  if (isObject(value)) {
    if (isLocationObject(value)) return pickLocation(value);
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (CRED_LOCATION_KEY.test(k)) {
        out[k] = Array.isArray(v) ? v.map(pickLocation) : pickLocation(v);
      } else if (SECRET_KEY.test(k)) {
        out[k] = MARK;
      } else {
        out[k] = redact(v);
      }
    }
    return out;
  }
  return value;
}
