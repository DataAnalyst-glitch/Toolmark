import { createHash } from "node:crypto";

/**
 * Canonical JSON: object keys sorted recursively (UTF-16 code unit order),
 * no whitespace, arrays in order. Throws on undefined and non-finite numbers.
 */
export function canonicalize(value) {
  if (value === undefined) throw new TypeError("canonicalize: undefined is not allowed");
  if (value === null) return "null";
  switch (typeof value) {
    case "string":
    case "boolean":
      return JSON.stringify(value);
    case "number":
      if (!Number.isFinite(value)) {
        throw new TypeError("canonicalize: non-finite number is not allowed");
      }
      return JSON.stringify(value);
    case "object": {
      if (Array.isArray(value)) {
        return "[" + value.map((v) => canonicalize(v)).join(",") + "]";
      }
      // Default code-unit sort is UTF-16 code unit order.
      const keys = Object.keys(value).sort();
      const parts = keys.map((k) => {
        if (value[k] === undefined) {
          throw new TypeError(`canonicalize: undefined value at key "${k}"`);
        }
        return JSON.stringify(k) + ":" + canonicalize(value[k]);
      });
      return "{" + parts.join(",") + "}";
    }
    default:
      throw new TypeError(`canonicalize: unsupported type ${typeof value}`);
  }
}

/** SHA-256 of a UTF-8 string, 64 lowercase hex chars. */
export function sha256Hex(string) {
  return createHash("sha256").update(string, "utf8").digest("hex");
}
