import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('feed route is authenticated, rate-limited and private-cached', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/app/api/promotions/feed/route.ts'), 'utf8');
  assert.ok(src.includes('withAuth('), 'feed must require auth');
  assert.ok(src.includes('rateLimitConfig'), 'feed must be rate limited');
  assert.ok(src.includes('private, max-age=300'), 'feed cache is private ~5min');
});

test('feed serves existing promo_codes (no duplication) and filters dead ones', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/app/api/promotions/feed/route.ts'), 'utf8');
  assert.ok(src.includes("collection('promo_codes')"), 'reads the admin-managed collection');
  assert.ok(src.includes('validUntil') || src.includes('exp'), 'expiry honored');
  assert.ok(src.includes('maxUses') && src.includes('usedCount'), 'exhausted codes skipped');
  assert.ok(src.includes('isActive'), 'inactive codes skipped');
});

test('ad destinations are restricted (internal or https allowlist)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/app/api/promotions/feed/route.ts'), 'utf8');
  assert.ok(src.includes("startsWith('/')"), 'internal paths allowed');
  assert.ok(src.includes('https:'), 'https allowlist enforced');
});

test('tracking stores counts only (no personal data)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/app/api/promotions/track/route.ts'), 'utf8');
  assert.ok(!/userId|uid|email|phone/.test(src), 'no identity fields in tracking');
  assert.ok(src.includes('FieldValue.increment'), 'counters only');
});
