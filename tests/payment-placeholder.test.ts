import assert from 'node:assert/strict';
import test from 'node:test';
import { PaymentPlaceholder } from '../src/lib/payments/placeholder';

test('payment operations fail closed until the central Payment Service is enabled', () => {
  assert.throws(
    () => PaymentPlaceholder(),
    /Payments not enabled/,
  );
});
