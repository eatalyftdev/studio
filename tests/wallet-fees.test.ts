import assert from 'node:assert/strict';
import test from 'node:test';
import {
  needsAdminApproval,
  quoteWithdrawal,
  transferFee,
  WITHDRAWAL_AUTO_APPROVE_MINOR,
  WITHDRAWAL_MAX_MINOR,
  WITHDRAWAL_MIN_MINOR,
} from '../src/lib/wallet/fees';
import { hashPin, isValidPinShape, verifyPin } from '../src/lib/wallet/pin';

test('transfer fee is 3% rounded', () => {
  assert.equal(transferFee(10000), 300);
  assert.equal(transferFee(100), 3);
  assert.equal(transferFee(10), 0); // rounds down — documented
});

test('withdrawal quote enforces min/max and never charges a withdrawal fee', () => {
  const q = quoteWithdrawal(100_000);
  assert.equal(q.fee, 0);
  assert.equal(q.net, 100_000);
  assert.throws(() => quoteWithdrawal(WITHDRAWAL_MIN_MINOR - 1), /Minimum/);
  assert.throws(() => quoteWithdrawal(WITHDRAWAL_MAX_MINOR + 1), /Maximum/);
  assert.throws(() => quoteWithdrawal(0), /INVALID_AMOUNT/);
  assert.throws(() => quoteWithdrawal(-5), /INVALID_AMOUNT/);
});

test('auto-approval threshold', () => {
  assert.equal(needsAdminApproval(WITHDRAWAL_AUTO_APPROVE_MINOR), false);
  assert.equal(needsAdminApproval(WITHDRAWAL_AUTO_APPROVE_MINOR + 1), true);
});

test('transaction PIN shape + bcrypt round-trip', async () => {
  assert.equal(isValidPinShape('1234'), true);
  assert.equal(isValidPinShape('123456'), true);
  assert.equal(isValidPinShape('123'), false);
  assert.equal(isValidPinShape('12a4'), false);
  const hash = await hashPin('4958');
  assert.ok(!hash.includes('4958'));
  assert.equal(await verifyPin('4958', hash), true);
  assert.equal(await verifyPin('0000', hash), false);
  assert.equal(await verifyPin('', hash), false);
});
