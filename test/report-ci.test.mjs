import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const ci = read('.github/workflows/ci.yml');
const lines = ci.split(/\r?\n/);
const idx = (re) => lines.findIndex((l) => re.test(l));

test('1.2 triggers push and pull_request', () => {
  assert.match(ci, /^on:\s*\n\s+push:\s*\n\s+pull_request:/m);
});

test('1.3 matrix has exactly ubuntu-latest and windows-latest', () => {
  const m = ci.match(/^\s*os:\s*\[([^\]]*)\]/m);
  assert.ok(m, 'os matrix present');
  const oses = m[1].split(',').map((s) => s.trim());
  assert.deepEqual(oses, ['ubuntu-latest', 'windows-latest']);
  const j = idx(/^jobs:\s*$/);
  const jobKeys = [];
  for (let i = j + 1; i < lines.length && (lines[i] === '' || /^\s/.test(lines[i])); i++) {
    if (/^ {2}[\w-]+:\s*$/.test(lines[i])) jobKeys.push(lines[i].trim());
  }
  assert.equal(jobKeys.length, 1, 'one job');
});

test('1.4 Node 24 via setup-node', () => {
  assert.match(ci, /actions\/checkout@v5/);
  assert.match(ci, /actions\/setup-node@v5/);
  assert.match(ci, /node-version:\s*"?24"?\s*$/m);
});

test('1.5 npm ci then npm test', () => {
  const a = idx(/run:\s*npm ci\s*$/);
  const b = idx(/run:\s*npm test\s*$/);
  assert.ok(a >= 0 && b > a);
});

test('1.6 permissions contents: read only', () => {
  const i = idx(/^permissions:\s*$/);
  assert.ok(i >= 0);
  assert.match(lines[i + 1], /^\s+contents:\s*read\s*$/);
  assert.ok(lines[i + 2] === undefined || lines[i + 2] === '' || /^\S/.test(lines[i + 2]));
  assert.equal((ci.match(/^\s*permissions:/gm) || []).length, 1);
});

test('1.7 no secrets and no deploy, publish or release step', () => {
  assert.doesNotMatch(ci, /secrets/i);
  assert.doesNotMatch(ci, /deploy|publish|release/i);
});

test('1.8 git user.name and user.email set before npm test', () => {
  const t = idx(/run:\s*npm test\s*$/);
  const e = idx(/git config --global user\.email/);
  const n = idx(/git config --global user\.name/);
  assert.ok(e >= 0 && e < t);
  assert.ok(n >= 0 && n < t);
});

test('1.11 demo check step after npm test runs npm run demo', () => {
  const t = idx(/run:\s*npm test\s*$/);
  const d = idx(/^\s+npm run demo\s*$/);
  assert.ok(d > t);
  assert.match(ci, /if:\s*hashFiles\('scripts\/demo\.mjs'\) != ''/);
  assert.match(ci, /shell:\s*bash/);
});

test('1.12 demo check fails on diff or untracked files', () => {
  const d = idx(/^\s+npm run demo\s*$/);
  const g = idx(/^\s+git diff --exit-code -- docs\/demo\s*$/);
  const u = idx(/git ls-files --others --exclude-standard -- docs\/demo/);
  assert.ok(g > d && u > g);
  assert.match(lines[u], /test -z/);
});

test('1.13 .gitattributes has the docs/demo rule', () => {
  assert.ok(read('.gitattributes').split(/\r?\n/).includes('docs/demo/** text eol=lf'));
});

test('1.10 README shows the CI badge linking to the workflow runs', () => {
  assert.match(read('README.md'), /actions\/workflows\/ci\.yml/);
});

test('src/ has no quoted "safe", "pass" or "clear" literals', () => {
  const walk = (d) =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f);
      return statSync(p).isDirectory() ? walk(p) : p.endsWith('.mjs') ? [p] : [];
    });
  for (const f of walk(join(root, 'src'))) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /(["'`])(safe|pass|clear)\1/, f);
  }
});
