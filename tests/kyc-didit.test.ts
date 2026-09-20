import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';
import {
  canonicalJson,
  diditProvider,
  isFreshTimestamp,
} from '../src/lib/kyc/providers/didit';

const SECRET = 'whsec_test_shared_key';

function hmac(data: string): string {
  return createHmac('sha256', SECRET).update(data, 'utf8').digest('hex');
}

const ENVELOPE = {
  webhook_type: 'status.updated',
  event_id: '9c0c8b8a-1111-4222-9333-666666666666',
  session_id: 'ses_3daf4c64',
  status: 'Approved',
  timestamp: Math.floor(Date.now() / 1000),
  created_at: Math.floor(Date.now() / 1000),
  application_id: 'app-1',
  environment: 'sandbox',
  workflow_id: 'wf_1',
  vendor_data: 'user-42',
};

test('canonicalJson sorts top-level keys, preserves unicode', () => {
  const out = canonicalJson({ z: 1, a: 'Côte', m: [1] });
  assert.equal(out, JSON.stringify({ a: 'Côte', m: [1], z: 1 }));
  assert.match(out, /Côte/); // NOT \uXXXX escaped
});

test('V2 signature verifies (recommended scheme)', () => {
  const raw = JSON.stringify(ENVELOPE);
  const headers = { 'x-signature-v2': hmac(canonicalJson(ENVELOPE)), 'x-timestamp': String(ENVELOPE.timestamp) };
  assert.deepEqual(diditProvider.verifySignature(raw, headers, SECRET), { valid: true, method: 'v2' });
});

test('raw-bytes signature verifies as fallback', () => {
  const raw = JSON.stringify(ENVELOPE);
  const headers = { 'x-signature': hmac(raw), 'x-timestamp': String(ENVELOPE.timestamp) };
  assert.deepEqual(diditProvider.verifySignature(raw, headers, SECRET), { valid: true, method: 'raw' });
});

test('simple envelope signature verifies (weakest, last resort)', () => {
  const raw = JSON.stringify(ENVELOPE);
  const material = `${ENVELOPE.timestamp}:${ENVELOPE.session_id}:${ENVELOPE.status}:${ENVELOPE.webhook_type}`;
  const headers = { 'x-signature-simple': hmac(material), 'x-timestamp': String(ENVELOPE.timestamp) };
  assert.deepEqual(diditProvider.verifySignature(raw, headers, SECRET), { valid: true, method: 'simple' });
});

test('fake signature fails closed (expect 401 upstream)', () => {
  const raw = JSON.stringify(ENVELOPE);
  assert.deepEqual(
    diditProvider.verifySignature(raw, { 'x-signature-v2': '0'.repeat(64) }, SECRET),
    { valid: false, method: null },
  );
  assert.deepEqual(diditProvider.verifySignature(raw, {}, SECRET), { valid: false, method: null });
  assert.deepEqual(diditProvider.verifySignature(raw, { 'x-signature-v2': hmac('x') }, ''), { valid: false, method: null });
});

test('V2 beats raw when both present (strongest wins)', () => {
  const raw = JSON.stringify(ENVELOPE);
  const headers = {
    'x-signature-v2': hmac(canonicalJson(ENVELOPE)),
    'x-signature': '0'.repeat(64),
  };
  assert.deepEqual(diditProvider.verifySignature(raw, headers, SECRET), { valid: true, method: 'v2' });
});

test('timestamp freshness: 5-minute tolerance', () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(isFreshTimestamp(now), true);
  assert.equal(isFreshTimestamp(now - 299), true);
  assert.equal(isFreshTimestamp(now - 301), false);
  assert.equal(isFreshTimestamp(now + 10_000), false); // future drift rejected too
  assert.equal(isFreshTimestamp(0), false);
  assert.equal(isFreshTimestamp(NaN), false);
});

test('parseWebhook accepts the flat envelope', () => {
  const e = diditProvider.parseWebhook(ENVELOPE);
  assert.equal(e.eventId, ENVELOPE.event_id);
  assert.equal(e.sessionId, ENVELOPE.session_id);
  assert.equal(e.environment, 'sandbox');
  assert.equal(e.vendorData, 'user-42');
  assert.equal(e.hasDecision, false);
});

test('parseWebhook rejects malformed envelopes (expect 400 upstream)', () => {
  assert.throws(() => diditProvider.parseWebhook(null), /BAD_BODY/);
  assert.throws(() => diditProvider.parseWebhook({ event_id: 'x' }), /BAD_ENVELOPE/);
  assert.throws(() => diditProvider.parseWebhook('str'), /BAD_BODY/);
});
