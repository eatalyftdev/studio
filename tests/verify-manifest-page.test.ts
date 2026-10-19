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
  for (const pii of ['customerName', 'passengerName', 'seatNumber', 'sellerName', 'traveller_name', 'manifestItems']) {
    assert.ok(!src.includes(pii), `verification page must not touch ${pii}`);
  }
  assert.ok(src.includes('getManifestById'), 'page reads through the Firestore store');
  assert.ok(src.includes('totals'));
  assert.ok(src.includes('trip_snapshot'));
  assert.ok(!src.includes('supabase'), 'page must not depend on Supabase');
});

test('the verification page is rate limited per IP', () => {
  assert.match(src, /serverRateLimit\(/);
  assert.match(src, /x-forwarded-for/);
});

test('the verification page awaits params (Next 15)', () => {
  assert.match(src, /params:\s*Promise</);
  assert.match(src, /await params/);
});
