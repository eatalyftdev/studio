import assert from 'node:assert/strict';
import test from 'node:test';
import { ctr, validateAd, validateArt, validateDestination, validatePriority, validateSchedule } from '../src/lib/promo-ads';

const GOOD = {
  headline: 'Ride weekend',
  body: 'Half fares Saturday',
  cta: 'Book now',
  destination: '/bus?promo=RIDE50',
  art: '/dashboard-assets/promo/promo-bus-banner.svg',
  startsAt: '2026-01-01T00:00',
  endsAt: '2026-12-31T00:00',
  priority: 10,
  audience: { roles: ['customer'] },
  isActive: true,
};

test('destination allowlist: internal or https only', () => {
  assert.equal(validateDestination('/bus?promo=X'), null);
  assert.equal(validateDestination('https://eatalyft.cm/offers'), null);
  assert.ok(validateDestination('http://evil.test/x'));
  assert.ok(validateDestination('javascript:alert(1)'));
  assert.ok(validateDestination('//evil.test/x'));
  assert.ok(validateDestination(''));
  assert.ok(validateDestination('ftp://x.test/y'));
});

test('schedule must be ordered', () => {
  assert.equal(validateSchedule(null, null), null);
  assert.equal(validateSchedule('2026-01-01', '2026-02-01'), null);
  assert.ok(validateSchedule('2026-02-01', '2026-01-01'));
  assert.ok(validateSchedule('nope', null));
});

test('priority is a bounded integer', () => {
  assert.equal(validatePriority(0), null);
  assert.equal(validatePriority(100), null);
  assert.ok(validatePriority(-1));
  assert.ok(validatePriority(101));
  assert.ok(validatePriority(1.5));
  assert.ok(validatePriority('high'));
});

test('art accepts pack, internal and https only', () => {
  assert.equal(validateArt('/dashboard-assets/promo/promo-bus-banner.svg'), null);
  assert.equal(validateArt('/uploads/a.svg'), null);
  assert.equal(validateArt('https://cdn.test/a.svg'), null);
  assert.ok(validateArt(''));
  assert.ok(validateArt('http://cdn.test/a.svg'));
  assert.ok(validateArt('data:image/svg+xml;base64,xxx'));
});

test('full ad validation reports the first problem', () => {
  assert.equal(validateAd(GOOD), null);
  assert.ok(validateAd({ ...GOOD, headline: '  ' }));
  assert.ok(validateAd({ ...GOOD, destination: 'http://x.test' }));
  assert.ok(validateAd({ ...GOOD, startsAt: '2026-05-01', endsAt: '2026-04-01' }));
  assert.ok(validateAd({ ...GOOD, priority: 500 }));
});

test('CTR renders safely with no impressions', () => {
  assert.equal(ctr(0, 0), '—');
  assert.equal(ctr(200, 10), '5.0%');
});
