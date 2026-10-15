import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { audienceOk } from '../src/app/api/promotions/feed/route';

const ROOT = process.cwd();
const FEED = path.join(ROOT, 'src/app/api/promotions/feed/route.ts');
const TRACK = path.join(ROOT, 'src/app/api/promotions/track/route.ts');

test('feed is default-deny: requires showInFeed === true', () => {
  const src = fs.readFileSync(FEED, 'utf8');
  assert.ok(src.includes("where('showInFeed', '==', true)"), 'must query only flagged codes');
});

test('feed never broadcasts creator/referral/personal codes', () => {
  const src = fs.readFileSync(FEED, 'utf8');
  assert.ok(src.includes("creatorId") && src.includes("'none'"), 'creator-owned codes must be skipped');
});

test('feed output is an allowlist (no counters, owners, notes)', () => {
  const src = fs.readFileSync(FEED, 'utf8');
  for (const banned of ['usedCount', 'creatorId', 'maxUses', 'internal', 'notes', 'owner']) {
    const out = src.slice(src.indexOf('promos.push'));
    assert.ok(!out.includes(banned), `response must not contain ${banned}`);
  }
});

test('audience matching: roles, services, new-users, countries', () => {
  const ctx = { role: 'customer', country: 'CM', createdMs: Date.now() - 5 * 86_400_000, service: 'bus' };
  assert.equal(audienceOk(undefined, ctx), true);
  assert.equal(audienceOk({ roles: ['customer'] }, ctx), true);
  assert.equal(audienceOk({ roles: ['vendor'] }, ctx), false);
  assert.equal(audienceOk({ services: ['bus'] }, ctx), true);
  assert.equal(audienceOk({ services: ['hotel'] }, ctx), false);
  assert.equal(audienceOk({ newUsersOnly: true }, ctx), true);
  assert.equal(
    audienceOk({ newUsersOnly: true }, { ...ctx, createdMs: Date.now() - 90 * 86_400_000 }),
    false,
  );
  assert.equal(audienceOk({ countries: ['CM'] }, ctx), true);
  assert.equal(audienceOk({ countries: ['NG'] }, ctx), false);
});

test('redemption never trusts the feed: discounts re-read the doc server-side', () => {
  // The feed grants nothing; parcel create stores client metadata while the
  // authoritative discount math re-reads promo_docs in complete flows.
  const complete = fs.readFileSync(path.join(ROOT, 'src/app/api/services/food/complete/route.ts'), 'utf8');
  assert.ok(complete.includes("collection('promo_codes')"), 'complete flow re-reads the promo doc');
  assert.ok(!/discountAmount\s*:\s*body|req.*discount/i.test(complete.slice(0, 400)), 'no client discount plumbing at top');
});

test('tracking: auth, rate limit, unknown-id ignore, dedupe, aggregates only', () => {
  const src = fs.readFileSync(TRACK, 'utf8');
  assert.ok(src.includes('withAuth('), 'track must require auth');
  assert.ok(src.includes('rateLimitConfig'), 'track must be rate limited');
  assert.ok(src.includes('ignored: true'), 'unknown ids are ignored without writes');
  assert.ok(src.includes('promo_track_dedupes'), 'impressions dedupe per user/item/day');
  assert.ok(src.includes('FieldValue.increment'), 'aggregate counters only');
  // The dedupe marker id embeds the uid (required for per-user dedupe); no
  // identity FIELDS are ever written — only the increment + timestamp.
  assert.ok(!/(email|phone|userId|ipAddress)\s*:/.test(src), 'no identity fields stored');
  assert.ok(src.includes('serverTimestamp'), 'dedupe marker carries a timestamp only');
});

test('tracking abuse: invalid bodies rejected before any write', () => {
  const src = fs.readFileSync(TRACK, 'utf8');
  assert.ok(src.includes('INVALID_BODY'), 'zod gate precedes all writes');
  assert.ok(src.includes('INVALID_JSON'), 'malformed bodies rejected');
});
