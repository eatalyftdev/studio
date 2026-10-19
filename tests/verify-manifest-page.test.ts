import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_EXACT, isPublicPath } from '../src/lib/route-policy';

const PAGE = path.join(process.cwd(), 'src', 'app', 'verify', 'manifest', '[manifestId]', 'page.tsx');
const src = fs.readFileSync(PAGE, 'utf8');

test('the manifest verification route is public', () => {
  assert.ok(PUBLIC_EXACT.includes('/verify'));
  assert.equal(isPublicPath('/verify'), true);
  // Middleware treats /verify and its subpaths as public.
  const mw = fs.readFileSync(path.join(process.cwd(), 'src', 'middleware.ts'), 'utf8');
  assert.match(mw, /'\/verify'/);
});

test('the verification page reveals validity, counts and totals only', () => {
  const select = src.match(/\.select\(([\s\S]*?)\)/)?.[1] ?? '';
  assert.ok(select.length > 0, 'page must select an explicit column list');
  for (const pii of ['customerName', 'passengerName', 'phone', 'seatNumber', 'sellerName']) {
    assert.ok(!select.includes(pii), `verification page must not select ${pii}`);
  }
  assert.match(select, /data_hash/);
  assert.match(select, /totals/);
});

test('the verification page is rate limited per IP', () => {
  assert.match(src, /serverRateLimit\(/);
  assert.match(src, /x-forwarded-for/);
});

test('the verification page awaits params (Next 15)', () => {
  assert.match(src, /params:\s*Promise</);
  assert.match(src, /await params/);
});
