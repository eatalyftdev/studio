import assert from 'node:assert/strict';
import test from 'node:test';
import {
  convertXafMinor,
  decimalsFor,
  formatMinor,
  fromMinor,
  hotelSearchSchema,
  listingInputSchema,
  quoteCountdownMs,
  toMinor,
} from '../packages/utils/src/index';
import { missingFrKeys, translate } from '../packages/i18n/src/index';

test('minor-unit math round-trips per currency', () => {
  assert.equal(toMinor(25000, 'XAF'), 25000);
  assert.equal(toMinor(10.5, 'USD'), 1050);
  assert.equal(fromMinor(1050, 'USD'), 10.5);
  assert.equal(decimalsFor('XAF'), 0);
  assert.equal(decimalsFor('EUR'), 2);
  assert.equal(decimalsFor('USD', 3), 3);
});

test('XAF→target conversion stays integer', () => {
  // 10 000 XAF at 0.0016 → $16.00 → 1600 minor
  assert.equal(convertXafMinor(10000, 0.0016, 2), 1600);
  assert.equal(convertXafMinor(24375, 0.0015245284, 2), 3716);
});

test('formatMinor renders currency-tagged strings', () => {
  // Group separator may be a regular space, NBSP (U+00A0) or narrow NBSP
  // (U+202F) depending on the Intl locale data — accept all three.
  assert.match(formatMinor(25000, 'XAF'), /25[, \u00a0\u202f]?000/);
  assert.match(formatMinor(25000, 'XAF'), /FCFA|XAF|₣/);
  assert.match(formatMinor(1600, 'USD', 'en-US'), /\$/);
});

test('quote countdown clamps at zero', () => {
  assert.ok(quoteCountdownMs(new Date(Date.now() + 60_000).toISOString()) > 50_000);
  assert.equal(quoteCountdownMs(new Date(Date.now() - 1000).toISOString()), 0);
});

test('listing input schema accepts a valid wizard payload', () => {
  const r = listingInputSchema.safeParse({
    kind: 'rent',
    title: '3BR apartment in Akwa with parking',
    priceMinor: 150000,
    currency: 'xaf',
    countryCode: 'CM',
    city: 'Douala',
    lat: 4.05,
    lng: 9.76,
  });
  assert.equal(r.success, true);
  if (r.success) assert.equal(r.data.currency, 'XAF');
});

test('listing input schema rejects short titles and bad coords', () => {
  assert.equal(listingInputSchema.safeParse({ kind: 'rent', title: 'tiny', priceMinor: 1, currency: 'XAF', countryCode: 'CM', city: 'D' }).success, false);
  assert.equal(
    listingInputSchema.safeParse({ kind: 'sale', title: 'A valid long enough title here', priceMinor: 1, currency: 'XAF', countryCode: 'CM', city: 'Douala', lat: 99, lng: 0 }).success,
    false,
  );
});

test('hotel search schema enforces date shape + guest bounds', () => {
  assert.equal(
    hotelSearchSchema.safeParse({ city: 'Douala', checkIn: '2026-10-01', checkOut: '2026-10-03', guests: 2 }).success,
    true,
  );
  assert.equal(
    hotelSearchSchema.safeParse({ city: 'D', checkIn: '10/01/2026', checkOut: '2026-10-03', guests: 99 }).success,
    false,
  );
});

test('mobile i18n has no FR gaps and falls back to EN', () => {
  assert.deepEqual(missingFrKeys(), []);
  assert.equal(translate('fr', 'kyc_start'), 'Commencer la vérification');
  assert.equal(translate('fr', 'no.such.key'), 'no.such.key');
  assert.equal(translate('en', 'kyc_tier_locked', { tier: 2 }), 'Requires identity tier 2');
});

import { existsSync, readFileSync } from 'node:fs';

test('mobile P2P wallet contract has a matching Firebase backend route', () => {
  const mobileApi = readFileSync('mobile/shared/api.ts', 'utf8');
  assert.match(mobileApi, /'\\/api\\/wallet\\/send'/);
  assert.equal(existsSync('src/app/api/wallet/send/route.ts'), true);
});

test('customer Safe PIN verification is server-backed', () => {
  const secureAuth = readFileSync('mobile/customer/hooks/useSecureAuth.ts', 'utf8');
  const setup = readFileSync('mobile/customer/app/signup/pin.tsx', 'utf8');
  assert.match(secureAuth, /\\/api\\/user\\/security\\/pin/);
  assert.match(setup, /action: 'set'/);
  assert.doesNotMatch(secureAuth, /getItemAsync\\(['"]eatalyft_pin/);
});

test('mutating mobile API requests are not automatically replayed', () => {
  const mobileApi = readFileSync('mobile/shared/api.ts', 'utf8');
  assert.match(mobileApi, /const retryable = \\(options\\.method \\|\\| 'GET'\\)\\.toUpperCase\\(\\) === 'GET'/);
});
