import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertTransition,
  canTransition,
  isTerminal,
  ParcelTransitionError,
} from '../src/lib/parcels/machine';
import {
  generateDeliveryOtp,
  hashDeliveryOtp,
  verifyDeliveryOtp,
} from '../src/lib/parcels/otp';

test('happy-path flow is legal end to end', () => {
  const path = [
    'created',
    'payment_confirmed',
    'awaiting_assignment',
    'assigned',
    'picked_up',
    'in_transit',
    'delivered',
    'settled',
  ];
  for (let i = 0; i < path.length - 1; i++) {
    assert.equal(canTransition(path[i]!, path[i + 1]!), true, `${path[i]} → ${path[i + 1]}`);
  }
});

test('skipped states and resurrection are rejected', () => {
  assert.equal(canTransition('assigned', 'delivered'), false); // skip picked_up/in_transit
  assert.equal(canTransition('delivered', 'in_transit'), false); // backwards
  assert.equal(canTransition('settled', 'returned'), false); // terminal
  assert.equal(canTransition('cancelled', 'created'), false); // terminal
  assert.throws(() => assertTransition('assigned', 'delivered'), ParcelTransitionError);
});

test('failure/return loops re-enter the queue', () => {
  assert.equal(canTransition('failed', 'awaiting_assignment'), true);
  assert.equal(canTransition('returned', 'awaiting_assignment'), true);
  assert.equal(canTransition('failed', 'cancelled'), true);
});

test('legacy states bridge into the flow', () => {
  assert.equal(canTransition('requested', 'awaiting_assignment'), true);
  assert.equal(canTransition('pending', 'payment_confirmed'), true);
});

test('terminal detection', () => {
  assert.equal(isTerminal('settled'), true);
  assert.equal(isTerminal('cancelled'), true);
  assert.equal(isTerminal('delivered'), false);
});

test('delivery OTP: code verifies, wrong code fails, hash is opaque', () => {
  const { code, hash } = generateDeliveryOtp();
  assert.match(code, /^\d{6}$/);
  assert.equal(hash.length, 64);
  assert.ok(!hash.includes(code));
  assert.equal(verifyDeliveryOtp(code, hash), true);
  assert.equal(verifyDeliveryOtp('000000', hash), code === '000000');
  assert.equal(verifyDeliveryOtp('', hash), false);
  assert.equal(verifyDeliveryOtp(code, 'x'.repeat(64)), false);
  assert.equal(hashDeliveryOtp(code), hash); // deterministic
});
