import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalize, sha256Hex } from "../src/canon.mjs";

test("sorts top-level keys", () => {
  assert.equal(canonicalize({ b: 1, a: 2 }), '{"a":2,"b":1}');
});

test("sorts nested keys, keeps array order", () => {
  assert.equal(
    canonicalize({ z: [3, 1, { y: 1, x: 2 }], a: { d: null, c: true } }),
    '{"a":{"c":true,"d":null},"z":[3,1,{"x":2,"y":1}]}'
  );
});

test("uses UTF-16 code unit order", () => {
  // "\u{1F600}" is surrogates D83D DE00, which sorts before "\uFF5E"
  assert.equal(canonicalize({ "\uFF5E": 1, "\u{1F600}": 2 }), '{"\u{1F600}":2,"\uFF5E":1}');
});

test("no whitespace and string escaping", () => {
  assert.equal(canonicalize({ k: "a\"b\n" }), '{"k":"a\\"b\\n"}');
});

test("rejects undefined (top level, in object, in array)", () => {
  assert.throws(() => canonicalize(undefined), TypeError);
  assert.throws(() => canonicalize({ a: undefined }), TypeError);
  assert.throws(() => canonicalize([undefined]), TypeError);
});

test("rejects NaN and Infinity", () => {
  assert.throws(() => canonicalize(NaN), TypeError);
  assert.throws(() => canonicalize({ a: Infinity }), TypeError);
  assert.throws(() => canonicalize([-Infinity]), TypeError);
});

test("sha256Hex known vector for abc", () => {
  assert.equal(
    sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
});

test("sha256Hex returns 64 hex chars", () => {
  assert.match(sha256Hex(""), /^[0-9a-f]{64}$/);
});
