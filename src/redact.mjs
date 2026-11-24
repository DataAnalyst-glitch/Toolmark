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
const URL_USERINFO = /\b([a-z][a-z0-9+.-]*:\/\/[^\s\/:@]+):[^\s\/@]+@/gi;
const AUTH_HEADER = /\b(Authorization[ \t]*:[ \t]*)(?:(Basic|Bearer|Digest|Token|Negotiate|NTLM|AWS4-HMAC-SHA256|ApiKey)[ \t]+)?\S+/gi;
const API_KEY_HEADER = /\b(X-Api-Key[ \t]*:[ \t]*)\S+/gi;
const JSON_PAIR = new RegExp(
  `("[^"\\\\\\r\\n]*(?:${SECRET_WORDS})[^"\\\\\\r\\n]*"[ \\t]*:[ \\t]*)"(?:[^"\\\\]|\\\\.)*"`,
  "gi",
);
const TOKEN_PREFIX = /\b(?:ghp_|gho_|github_pat_|xoxb-|xoxp-|sk-)[A-Za-z0-9_-]{16,}/g;
const KEY_VALUE = new RegExp(
  `([A-Za-z0-9_.-]*(?:${SECRET_WORDS})[A-Za-z0-9_.-]*)[ \\t]*=[ \\t]*("[^"]*"|'[^']*'|\\S+)`,
  "gi",
);

function redactString(s) {
  return s
    .replace(PEM, MARK)
    .replace(AWS_KEY, MARK)
    .replace(URL_USERINFO, `$1:${MARK}@`)
    .replace(AUTH_HEADER, (_m, head, scheme) => `${head}${scheme ? scheme + " " : ""}${MARK}`)
    .replace(API_KEY_HEADER, `$1${MARK}`)
    .replace(BEARER, `Bearer ${MARK}`)
    .replace(JSON_PAIR, `$1"${MARK}"`)
    .replace(TOKEN_PREFIX, MARK)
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
