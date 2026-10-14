import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ROUTE = path.join(ROOT, 'src/app/api/admin/content/homepage/route.ts');

test('homepage content route exists', () => {
  assert.ok(fs.existsSync(ROUTE), 'src/app/api/admin/content/homepage/route.ts missing');
});

test('document path is a valid Firestore document path (odd segments)', () => {
  const src = fs.readFileSync(ROUTE, 'utf8');
  const m = src.match(/const DOC = '([^']+)'/);
  assert.ok(m, 'DOC constant not found');
  const segments = m[1].split('/').filter(Boolean);
  assert.equal(segments.length % 2, 1, `document path must have odd segments, got: ${m[1]}`);
  assert.equal(m[1], 'system/content/homepage');
});

test('both verbs require the content permission (never public)', () => {
  const src = fs.readFileSync(ROUTE, 'utf8');
  const guarded = (src.match(/withAdminAuth\(/g) || []).length;
  assert.ok(guarded >= 2, 'GET and POST must both go through withAdminAuth');
  assert.ok(src.includes(`'content'`), 'permission gate must be the content permission');
});

test('GET degrades to {} when the doc is missing (no 404/500 leak)', () => {
  const src = fs.readFileSync(ROUTE, 'utf8');
  assert.ok(src.includes('snap?.exists ? snap.data() : {}'), 'GET must return {} for a missing doc');
});
