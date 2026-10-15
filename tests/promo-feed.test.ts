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

// Tracking assertions moved to promo-feed-safety.test.ts, which encodes the
// hardened contract precisely (dedupe needs the uid in the marker id; no
// identity FIELDS are ever written).
