import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { redact } from "../src/redact.mjs";

// All credentials below are fake.
const FAKE_AKIA = "AKIAFAKEFAKEFAKE1234";
const FAKE_PEM =
  "-----BEGIN RSA PRIVATE KEY-----\nZmFrZWZha2VmYWtl\nbm90cmVhbA==\n-----END RSA PRIVATE KEY-----";

test("values under secret-like keys are replaced", () => {
  const out = redact({
    password: "fake-pass-1",
    apiKey: "fake-key-2",
    api_key: "fake-key-3",
    Authorization: "fake-auth",
    nested: { clientSecret: "fake-s", token: 12345, ok: "visible" },
  });
  assert.deepEqual(out, {
    password: "[REDACTED]",
    apiKey: "[REDACTED]",
    api_key: "[REDACTED]",
    Authorization: "[REDACTED]",
    nested: { clientSecret: "[REDACTED]", token: "[REDACTED]", ok: "visible" },
  });
});

test("string patterns are redacted", () => {
  const s = `run API_KEY=fake123 and DB_PASSWORD="fake pass" then Bearer fake.tok-en_1 ${FAKE_AKIA}\n${FAKE_PEM}\nend`;
  const out = redact(s);
  assert.equal(
    out,
    "run API_KEY=[REDACTED] and DB_PASSWORD=[REDACTED] then Bearer [REDACTED] [REDACTED]\n[REDACTED]\nend",
  );
});

test("non-secret text and primitives are unchanged", () => {
  assert.equal(redact("npm test passed"), "npm test passed");
  assert.equal(redact(42), 42);
  assert.equal(redact(null), null);
  assert.equal(redact(true), true);
});

test("arrays are handled recursively", () => {
  assert.deepEqual(redact([{ token: "x" }, "PASSWD=abc"]), [{ token: "[REDACTED]" }, "PASSWD=[REDACTED]"]);
});

test("credential locations keep only path, kind, exists, mode", () => {
  const loc = { path: "~/.aws/credentials", kind: "credential_file", exists: true, mode: "0600", contents: "fake-body", extra: 1 };
  assert.deepEqual(redact(loc), { path: "~/.aws/credentials", kind: "credential_file", exists: true, mode: "0600" });
  assert.deepEqual(redact({ credentialLocations: [loc] }), {
    credentialLocations: [{ path: "~/.aws/credentials", kind: "credential_file", exists: true, mode: "0600" }],
  });
});

test("input is not mutated", () => {
  const input = { a: { password: "fake" }, b: ["API_KEY=fake"] };
  const copy = structuredClone(input);
  redact(input);
  assert.deepEqual(input, copy);
});

test("redact is idempotent", () => {
  const inputs = [
    { password: "x", msg: `Authorization=Bearer fake.abc ${FAKE_AKIA} ${FAKE_PEM}` },
    "TOKEN='fake value' and Bearer abc",
    [{ path: "p", kind: "credential_file", exists: false, mode: null, body: "z" }],
  ];
  for (const i of inputs) {
    const once = redact(i);
    assert.deepEqual(redact(once), once);
  }
});

test("planted secret values do not appear in serialized output", () => {
  const out = JSON.stringify(redact({ cmd: "curl -H 'x' API_KEY=plantedvalue99", secret: "planted2", note: FAKE_AKIA }));
  for (const v of ["plantedvalue99", "planted2", FAKE_AKIA]) assert.ok(!out.includes(v));
});

// Example tests, one per added pattern (fake values only).
const R = "[REDACTED]";
const examples = [
  ["Authorization header keeps scheme", "Authorization: Basic ZmFrZTpmYWtl", `Authorization: Basic ${R}`],
  ["Authorization header, single value", "Authorization: fakevalue123", `Authorization: ${R}`],
  ["X-Api-Key header", "X-Api-Key: fakekey-123", `X-Api-Key: ${R}`],
  ["JSON-style secret key", '{"client_secret": "fake value", "name": "ok"}', `{"client_secret": "${R}", "name": "ok"}`],
  ["key = value with spaces", "DB_PASSWORD = fakepw1", `DB_PASSWORD=${R}`],
  ["URL user info", "git clone https://alice:fakepw@example.com/repo.git", `git clone https://alice:${R}@example.com/repo.git`],
  ["ghp_ token", "t ghp_FAKEFAKEFAKEFAKE1234 x", `t ${R} x`],
  ["gho_ token", "t gho_FAKEFAKEFAKEFAKE1234 x", `t ${R} x`],
  ["github_pat_ token", "t github_pat_FAKEFAKEFAKE_1234567 x", `t ${R} x`],
  ["xoxb- token", "t xoxb-1111-2222-FAKEFAKEFAKE x", `t ${R} x`],
  ["xoxp- token", "t xoxp-1111-2222-FAKEFAKEFAKE x", `t ${R} x`],
  ["sk- token", "t sk-FAKEFAKEFAKEFAKE1234 x", `t ${R} x`],
];
for (const [name, input, expected] of examples) {
  test(`pattern: ${name}`, () => {
    const out = redact(input);
    assert.equal(out, expected);
    assert.equal(redact(out), out);
  });
}
// Feature: toolmark-core, Property 6: Redactor is idempotent and removes planted secrets
// Validates: Requirements 11.1, 11.2, 11.3
const alnum = "abcdefghijklmnopqrstuvwxyz0123456789".split("");
const fakeValue = fc.array(fc.constantFrom(...alnum), { minLength: 8, maxLength: 16 }).map((a) => "plant" + a.join(""));
const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("");
const keyName = fc.stringMatching(/^k_[a-z0-9]{0,8}$/);
const payload = fc.letrec((tie) => ({
  node: fc.oneof(
    { depthSize: "small", maxDepth: 3 },
    fc.string({ maxLength: 30 }),
    fc.integer(),
    fc.boolean(),
    fc.constant(null),
    fc.array(tie("node"), { maxLength: 4 }),
    fc.dictionary(keyName, tie("node"), { maxKeys: 4 }),
  ),
})).node;
const secretKey = fc.tuple(
  fc.constantFrom("password", "apiKey", "api_key", "api-key", "Authorization", "clientSecret", "token", "passwd", "credential"),
  fc.stringMatching(/^[a-z]{0,4}$/),
).map(([w, s]) => w + s);
const planted = fc.oneof(
  fc.tuple(secretKey, fakeValue).map(([k, v]) => ({ value: v, data: { [k]: v } })),
  fc.tuple(secretKey, fakeValue).map(([k, v]) => ({ value: v, data: { [k]: { inner: [v] } } })),
  fc.tuple(fc.constantFrom("API_KEY", "DB_PASSWORD", "my_token", "SECRET", "passwd"), fakeValue, fc.constantFrom("", '"', "'"))
    .map(([k, v, q]) => ({ value: v, data: `${k}=${q}${v}${q}` })),
  fakeValue.map((v) => ({ value: v, data: `Bearer ${v}` })),
  fc.array(fc.constantFrom(...upper), { minLength: 16, maxLength: 16 })
    .map((a) => "AKIA" + a.join(""))
    .map((v) => ({ value: v, data: v })),
  fakeValue.map((v) => ({ value: v, data: `-----BEGIN RSA PRIVATE KEY-----\n${v}\n-----END RSA PRIVATE KEY-----` })),
);

test("Property 6: redact is idempotent and removes planted secrets", () => {
  fc.assert(
    fc.property(payload, planted, payload, (noise, p, other) => {
      const once = redact(noise);
      assert.deepEqual(redact(once), once);

      const wrapped = { k_noise: noise, k_planted: typeof p.data === "string" ? `x ${p.data} y` : p.data, k_other: other };
      const out = redact(wrapped);
      assert.ok(!JSON.stringify(out).includes(p.value), `leaked ${p.value}`);
      assert.deepEqual(redact(out), out);
    }),
    { numRuns: 200 },
  );
});
