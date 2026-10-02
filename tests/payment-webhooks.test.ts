import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';
import { verifyNotchSignature, parseNotchEvent } from '../src/lib/notchpay-service';
import { verifyMeSombSignature, verifyNotchWebhook } from '../src/lib/payments/webhook';

const HASH = 'test-hash-key-do-not-use';

function notchSig(body: string): string {
  return createHmac('sha256', HASH).update(body, 'utf8').digest('hex');
}

test('notch: valid signature verifies, tampered body fails', () => {
  const body = JSON.stringify({ id: 'evt_1', type: 'payment.complete', data: {} });
  assert.equal(verifyNotchSignature(body, notchSig(body), HASH), true);
  assert.equal(verifyNotchSignature(body + ' ', notchSig(body), HASH), false);
  assert.equal(verifyNotchSignature(body, notchSig(body).replace(/^./, '0'), HASH), false);
  assert.equal(verifyNotchSignature('', notchSig(body), HASH), false);
  assert.equal(verifyNotchSignature(body, null, HASH), false);
});

test('notch webhook gate: missing hash key / header / body rejected', () => {
  const body = JSON.stringify({ id: 'evt_1', type: 'payment.complete', data: {} });
  const r1 = verifyNotchWebhook(body, null);
  assert.equal(r1.ok, false);
  const r2 = verifyNotchWebhook('', 'sig');
  assert.equal(r2.ok, false);
});

test('notch event parsing maps terminal states (payload never trusted for credit)', () => {
  const complete = parseNotchEvent(JSON.stringify({
    id: 'evt_9', type: 'payment.complete',
    data: { reference: 'trx.abc', trxref: 'EATALYFT-WALLET-X', amount: 5000, currency: 'XAF' },
  }));
  assert.equal(complete?.status, 'success');
  assert.equal(complete?.trxID, 'EATALYFT-WALLET-X');
  assert.equal(complete?.eventId, 'evt_9');

  const failed = parseNotchEvent(JSON.stringify({
    id: 'evt_10', type: 'payment.failed', data: { reference: 'trx.def' },
  }));
  assert.equal(failed?.status, 'failed');
  assert.equal(parseNotchEvent('not-json'), null);
  assert.equal(parseNotchEvent(JSON.stringify({ nope: 1 })), null);
});

test('mesomb: signature verifies; stale timestamp rejected (replay window)', () => {
  const body = JSON.stringify({ reference: 'EATALYFT-X' });
  const ts = Math.floor(Date.now() / 1000);
  const good = createHmac('sha256', 'secret').update(`${ts}.${body}`, 'utf8').digest('hex');
  const prev = process.env.MESOMB_WEBHOOK_SECRET;
  process.env.MESOMB_WEBHOOK_SECRET = 'secret';
  try {
    assert.equal(verifyMeSombSignature(body, `t=${ts},v1=${good}`).ok, true);
    const old = ts - 301;
    const oldSig = createHmac('sha256', 'secret').update(`${old}.${body}`, 'utf8').digest('hex');
    const stale = verifyMeSombSignature(body, `t=${old},v1=${oldSig}`);
    assert.equal(stale.ok, false);
    assert.equal(verifyMeSombSignature(body, 'garbage').ok, false);
    assert.equal(verifyMeSombSignature('', `t=${ts},v1=${good}`).ok, false);
  } finally {
    if (prev === undefined) delete process.env.MESOMB_WEBHOOK_SECRET;
    else process.env.MESOMB_WEBHOOK_SECRET = prev;
  }
});
