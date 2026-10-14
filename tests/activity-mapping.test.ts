import assert from 'node:assert/strict';
import test from 'node:test';
import { mapActivityItem, maskPhone, toActivityStatus, toWholeXaf } from '../src/lib/activity';

test('phone masking keeps country + prefix + tail only', () => {
  assert.equal(maskPhone('+237677123456'), '+237 677 *** 456');
  assert.equal(maskPhone('677123456'), '+237 677 *** 456');
  assert.equal(maskPhone('123'), '123');
  assert.equal(maskPhone(null), '');
});

test('status mapping covers lifecycle spellings', () => {
  const future = Date.now() + 86_400_000;
  const past = Date.now() - 86_400_000;
  assert.equal(toActivityStatus('boarding', future), 'ACTIVE');
  assert.equal(toActivityStatus('completed', past), 'COMPLETED');
  assert.equal(toActivityStatus('cancelled', past), 'CANCELLED');
  assert.equal(toActivityStatus('refunded', past), 'CANCELLED');
  assert.equal(toActivityStatus(undefined, future), 'UPCOMING');
  assert.equal(toActivityStatus(undefined, past), 'COMPLETED');
});

test('mapping keeps whole-XAF amounts and references', () => {
  const item = mapActivityItem({
    id: 'x1', type: 'bus', title: 'Express', amount: 7000.9,
    status: 'confirmed', timestampMs: Date.now(), relatedId: 'ETL-1',
  });
  assert.equal(item.domain, 'bus');
  assert.equal(item.amountXaf, 7000);
  assert.equal(item.reference, 'ETL-1');
  assert.equal(item.credit, false);
});

test('unknown domains and missing amounts degrade cleanly', () => {
  const item = mapActivityItem({ id: 'x2', type: 'parcel', timestampMs: Date.now() });
  assert.equal(item.domain, 'other');
  assert.equal(item.amountXaf, null);
  assert.equal(toWholeXaf(-5), 0);
});
