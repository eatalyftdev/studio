import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPaymentReference, deriveAttemptKey, referenceUniqueId } from '../src/lib/payments/reference';
import { protocolFeeFor, totalFor } from '../src/lib/payments/fees';

const UID = 'user_abc123';
const ORDER = 'req_xyz789';

function trxFor(attemptNumber?: number, attemptKey?: string) {
  const seed = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber, attemptKey });
  return buildPaymentReference({ serviceType: 'Wallet', uniqueId: seed });
}

test('same attempt submitted twice derives the same seed (double tap = one transaction)', () => {
  const first = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber: 1 });
  const retry = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber: 1 });
  assert.equal(first, retry);
  assert.equal(trxFor(1), trxFor(1));
});

test('a deliberate new attempt (bumped number) derives a new seed', () => {
  const first = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber: 1 });
  const second = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber: 2 });
  assert.notEqual(first, second);
  assert.notEqual(trxFor(1), trxFor(2));
});

test('client-supplied attempt key wins and is stable across callers', () => {
  const key = `${UID}-${ORDER}-3`;
  const a = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptKey: key });
  const b = deriveAttemptKey({ uid: 'someone-else', paymentRequestId: 'other', attemptKey: key });
  assert.equal(a, b);
  assert.ok(a.length > 0);
});

test('derivation never embeds a timestamp (stable across time)', () => {
  const a = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber: 1 });
  const b = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber: 1 });
  assert.equal(a, b);
  assert.ok(!/\d{13}/.test(a), 'seed must not contain a ms timestamp');
});

test('seed is Firestore-doc-id safe (cleaned, bounded)', () => {
  const seed = deriveAttemptKey({ uid: 'u id/with spaces', paymentRequestId: 'ord/er?x' });
  assert.ok(!/[\s/?]/.test(seed), 'seed must not contain spaces, slashes or query chars');
  assert.ok(seed.length <= 48, 'seed stays within the 48-char bound');
  assert.ok(seed.length > 0);
});

test('missing attempt number defaults to attempt 1', () => {
  const a = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER });
  const b = deriveAttemptKey({ uid: UID, paymentRequestId: ORDER, attemptNumber: 1 });
  assert.equal(a, b);
});

test('server fee rule: 2% ceil, whole XAF in and out', () => {
  assert.equal(protocolFeeFor(10000), 200);
  assert.equal(protocolFeeFor(100), 2);
  assert.equal(protocolFeeFor(1), 1);
  assert.equal(protocolFeeFor(0), 0);
  assert.equal(totalFor(10000), 10200);
  assert.ok(Number.isInteger(protocolFeeFor(999)));
  assert.ok(Number.isInteger(totalFor(999)));
});

test('referenceUniqueId preserves caller seeds verbatim when given', () => {
  assert.equal(referenceUniqueId('USR123-1727788800'), 'USR123-1727788800');
  assert.ok(/^EATALYFT-WALLET-/.test(trxFor(1)));
});
