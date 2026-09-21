/**
 * listing-workflow.test.ts — Phase 4 pure-logic tests (contact links).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCallUrl, buildWhatsAppUrl, maskPhone, toE164 } from '../src/lib/contact-links';

test('E.164 normalization accepts formats, rejects junk', () => {
  assert.equal(toE164('+237612345678'), '+237612345678');
  assert.equal(toE164('237 612 34 56 78'), '+237612345678');
  assert.equal(toE164('(237) 612-34-56-78'), '+237612345678');
  assert.equal(toE164('123'), null);
  assert.equal(toE164('1'.repeat(16)), null);
  assert.equal(toE164(null), null);
  assert.equal(toE164(12345678), null);
});

test('wa.me links carry digits + prefilled listing context', () => {
  const url = buildWhatsAppUrl('+237612345678', 'Villa Dunamis', 'abcd1234-efgh');
  assert.ok(url.startsWith('https://wa.me/237612345678?text='));
  assert.ok(url.includes('Villa%20Dunamis'));
  assert.ok(url.includes('abcd1234'));
  assert.equal(buildCallUrl('+237612345678'), 'tel:+237612345678');
});

test('masking hides middle digits but keeps country + tail', () => {
  const masked = maskPhone('+237612345678');
  assert.ok(masked.startsWith('+237'));
  assert.ok(masked.endsWith('78'));
  assert.ok(!masked.includes('6123456'));
});
