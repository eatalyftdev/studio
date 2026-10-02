/**
 * payment-reference.test.ts — Unified Payment Service Reference Specification.
 *
 *   EATALYFT-<SERVICE_TYPE>[-<AGENCY_SLUG>][-<BRANCH_SLUG>]-<UNIQUE_ID>
 *
 * Pure-module tests (no I/O, no env).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REFERENCE_PREFIX,
  SERVICE_TYPE_CODES,
  serviceTypeCode,
  referenceSlug,
  buildPaymentReference,
  parsePaymentReference,
  isEatalyftReference,
} from '../src/lib/payments/reference';

test('serviceTypeCode maps every supported service + aliases', () => {
  // Canonical codes round-trip.
  for (const code of SERVICE_TYPE_CODES) {
    assert.equal(serviceTypeCode(code), code, code);
    assert.equal(serviceTypeCode(code.toLowerCase()), code, `${code} (lowercase)`);
  }
  // Platform aliases collapse onto the supported set.
  assert.equal(serviceTypeCode('Top-Up'), 'WALLET');
  assert.equal(serviceTypeCode('topup'), 'WALLET');
  assert.equal(serviceTypeCode('Handyman'), 'WALLET');
  assert.equal(serviceTypeCode('Logistics'), 'PARCEL');
  assert.equal(serviceTypeCode('grocery'), 'FOOD');
  assert.equal(serviceTypeCode('stays'), 'HOTEL');
  // Missing/unknown never throws.
  assert.equal(serviceTypeCode(undefined), 'WALLET');
  assert.equal(serviceTypeCode(''), 'WALLET');
});

test('referenceSlug is uppercase alphanumeric and bounded', () => {
  assert.equal(referenceSlug('Transamcam'), 'TRANSAMCAM');
  assert.equal(referenceSlug('bon-apriso!'), 'BONAPRISO');
  assert.equal(referenceSlug('   '), '');
  assert.equal(referenceSlug(null), '');
  assert.ok(referenceSlug('x'.repeat(80)).length <= 32);
});

test('buildPaymentReference produces the three documented examples', () => {
  assert.equal(
    buildPaymentReference({ serviceType: 'Bus', agencySlug: 'Transamcam', branchSlug: 'Douala', uniqueId: '987654' }),
    'EATALYFT-BUS-TRANSAMCAM-DOUALA-987654'
  );
  assert.equal(
    buildPaymentReference({ serviceType: 'Food', agencySlug: 'Pizza Hut', branchSlug: 'Bonapriso', uniqueId: '456789' }),
    'EATALYFT-FOOD-PIZZAHUT-BONAPRISO-456789'
  );
  assert.equal(
    buildPaymentReference({ serviceType: 'Wallet', uniqueId: 'USR123456-1727788800' }),
    'EATALYFT-WALLET-USR123456-1727788800'
  );
});

test('agency/branch are optional — no empty segments are emitted', () => {
  // 4-segment legacy shape (the `EATALYFT-` prefix carries one dash itself).
  const flat = buildPaymentReference({ serviceType: 'Ride', uniqueId: 'R123' });
  assert.equal(flat, 'EATALYFT-RIDE-R123');
  assert.equal(flat.split('-').length, 3);

  // Agency only.
  assert.equal(
    buildPaymentReference({ serviceType: 'Hotel', agencySlug: 'sawai', uniqueId: 'H9' }),
    'EATALYFT-HOTEL-SAWAI-H9'
  );

  // Blank slug input must not create '--'.
  const stray = buildPaymentReference({ serviceType: 'Parcel', agencySlug: '  ', branchSlug: undefined, uniqueId: 'P1' });
  assert.ok(!stray.includes('--'), stray);
});

test('buildPaymentReference auto-generates a unique id when omitted', () => {
  const a = buildPaymentReference({ serviceType: 'wallet' });
  const b = buildPaymentReference({ serviceType: 'wallet' });
  assert.ok(isEatalyftReference(a));
  assert.ok(a.startsWith('EATALYFT-WALLET-'));
  assert.notEqual(a, b, 'auto ids must not collide');
});

test('parsePaymentReference round-trips and finds agency/branch', () => {
  const ref = 'EATALYFT-BUS-TRANSAMCAM-DOUALA-987654';
  const parsed = parsePaymentReference(ref)!;
  assert.ok(parsed);
  assert.equal(parsed.reference, ref);
  assert.equal(parsed.code, 'BUS');
  assert.equal(parsed.agencySlug, 'TRANSAMCAM');
  assert.equal(parsed.branchSlug, 'DOUALA');
  assert.equal(parsed.uniqueId, '987654');

  // WALLET carries no agency/branch — the whole tail is the unique id.
  const flat = parsePaymentReference('EATALYFT-WALLET-USR123456-1727788800')!;
  assert.equal(flat.code, 'WALLET');
  assert.equal(flat.agencySlug, null);
  assert.equal(flat.branchSlug, null);
  assert.equal(flat.uniqueId, 'USR123456-1727788800');

  // Scoped code with agency only.
  const agencyOnly = parsePaymentReference('EATALYFT-FOOD-PIZZAHUT-456789')!;
  assert.equal(agencyOnly.agencySlug, 'PIZZAHUT');
  assert.equal(agencyOnly.branchSlug, null);
  assert.equal(agencyOnly.uniqueId, '456789');
});

test('isEatalyftReference guards non-ours', () => {
  assert.equal(isEatalyftReference('EATALYFT-FOOD-1'), true);
  assert.equal(isEatalyftReference('trx.abc'), false);
  assert.equal(isEatalyftReference(null), false);
  assert.equal(isEatalyftReference(42), false);
  // A bare prefix passes the prefix check but is not a parseable reference.
  assert.equal(isEatalyftReference(REFERENCE_PREFIX), true);
  assert.equal(parsePaymentReference(REFERENCE_PREFIX), null);
  assert.equal(parsePaymentReference('trx.abc'), null);
});
