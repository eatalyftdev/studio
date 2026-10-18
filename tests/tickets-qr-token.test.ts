import assert from 'node:assert/strict';
import test from 'node:test';
import {
  signTicketToken,
  verifyTicketToken,
  QR_TOKEN_PREFIX,
  type QrTokenPayload,
} from '../src/lib/tickets/qr-token';

const SECRET = 'unit-test-secret';
const NOW = 1_700_000_000_000; // ms

test('round-trips a signed token', () => {
  const token = signTicketToken('ticket-123', { secret: SECRET, ttlSeconds: 3600, nowMs: NOW });
  assert.ok(token && token.startsWith(`${QR_TOKEN_PREFIX}.`));
  const v = verifyTicketToken(token, { secret: SECRET, nowMs: NOW + 1000 });
  assert.equal(v?.bookingId, 'ticket-123');
});

test('token carries no personal data', () => {
  const token = signTicketToken('ticket-123', { secret: SECRET, nowMs: NOW })!;
  const body = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) as QrTokenPayload;
  assert.deepEqual(Object.keys(body).sort(), ['b', 'e']);
  assert.equal(body.b, 'ticket-123');
});

test('rejects tampered payload and signature', () => {
  const token = signTicketToken('ticket-123', { secret: SECRET, nowMs: NOW })!;
  const [p, body, sig] = token.split('.');
  const forged = `${p}.${body}.${sig.slice(0, -2)}xx`;
  assert.equal(verifyTicketToken(forged, { secret: SECRET, nowMs: NOW }), null);
  const swappedBody = signTicketToken('evil', { secret: SECRET, nowMs: NOW })!.split('.')[1];
  assert.equal(verifyTicketToken(`${p}.${swappedBody}.${sig}`, { secret: SECRET, nowMs: NOW }), null);
});

test('rejects wrong secret and expired tokens', () => {
  const token = signTicketToken('ticket-123', { secret: SECRET, ttlSeconds: 60, nowMs: NOW })!;
  assert.equal(verifyTicketToken(token, { secret: 'other', nowMs: NOW }), null);
  assert.equal(verifyTicketToken(token, { secret: SECRET, nowMs: NOW + 61_000 }), null);
});

test('returns null when no secret is configured', () => {
  assert.equal(signTicketToken('ticket-123', { secret: null }), null);
  assert.equal(verifyTicketToken('eyt1.abc.def', { secret: null }), null);
  assert.equal(verifyTicketToken(null, { secret: SECRET }), null);
  assert.equal(verifyTicketToken('garbage', { secret: SECRET }), null);
});
