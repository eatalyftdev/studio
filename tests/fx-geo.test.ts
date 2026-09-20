import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectCountry,
  fallbackCurrencyFor,
  normalizeCountry,
  regionFromAcceptLanguage,
} from '../src/lib/fx/geo';

test('explicit override wins over everything', () => {
  assert.deepEqual(
    detectCountry({ override: 'NG', vercelCountry: 'CM', acceptLanguage: 'fr-FR' }),
    { country: 'NG', via: 'override' },
  );
});

test('CDN headers beat Accept-Language', () => {
  assert.deepEqual(
    detectCountry({ vercelCountry: 'GH', acceptLanguage: 'fr-CM' }),
    { country: 'GH', via: 'header' },
  );
  assert.deepEqual(
    detectCountry({ cfCountry: 'us', acceptLanguage: 'fr-CM' }),
    { country: 'US', via: 'header' },
  );
});

test('Accept-Language region is used when no header', () => {
  assert.deepEqual(
    detectCountry({ acceptLanguage: 'fr-CM,fr;q=0.9,en;q=0.8' }),
    { country: 'CM', via: 'accept-language' },
  );
});

test('falls back to CM/XAF home default', () => {
  assert.deepEqual(detectCountry({}), { country: 'CM', via: 'default' });
  assert.deepEqual(detectCountry({ acceptLanguage: 'en' }), { country: 'CM', via: 'default' });
});

test('normalizeCountry rejects garbage', () => {
  assert.equal(normalizeCountry('cm'), 'CM');
  assert.equal(normalizeCountry(' CM '), 'CM');
  assert.equal(normalizeCountry('USA'), null);
  assert.equal(normalizeCountry(''), null);
  assert.equal(normalizeCountry(null), null);
  assert.equal(normalizeCountry(42), null);
});

test('regionFromAcceptLanguage edge cases', () => {
  assert.equal(regionFromAcceptLanguage(null), null);
  assert.equal(regionFromAcceptLanguage('en'), null);
  assert.equal(regionFromAcceptLanguage('en-US,en;q=0.9'), 'US');
});

test('fallback map covers CEMAC/UEMOA and majors, defaults to XAF', () => {
  assert.deepEqual(fallbackCurrencyFor('CM'), { currency: 'XAF', isSupported: true });
  assert.deepEqual(fallbackCurrencyFor('SN'), { currency: 'XOF', isSupported: false });
  assert.deepEqual(fallbackCurrencyFor('NG'), { currency: 'NGN', isSupported: false });
  assert.deepEqual(fallbackCurrencyFor('XX'), { currency: 'XAF', isSupported: false });
});
