import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { signTicketToken, verifyTicketToken } from '../src/lib/tickets/qr-token';
import { decideTicketValidation, type TicketRecord, type ScannerContext } from '../src/lib/tickets/validate';

const SECRET = 'unit-test-secret';
const NOW = 1_700_000_000_000;

const ticket = (over: Partial<TicketRecord> = {}): TicketRecord => ({
  id: 'bus_1',
  agencyId: 'agency_A',
  stationId: 'station_1',
  tripId: 'trip_1',
  paymentStatus: 'paid',
  status: 'confirmed',
  checkedIn: false,
  customerName: 'Awa Ngo',
  seatNumber: '12',
  from: 'Douala',
  to: 'Yaoundé',
  ...over,
});

const scanner = (over: Partial<ScannerContext> = {}): ScannerContext => ({
  agencyIds: ['agency_A'],
  stationId: 'station_1',
  role: 'station_staff',
  expectedTripId: 'trip_1',
  ...over,
});

// ── Token shape (opaque, unforgeable) ───────────────────────────────────────

test('QR token is opaque and carries no personal data', () => {
  const token = signTicketToken('bus_1', { secret: SECRET, nowMs: NOW })!;
  assert.ok(token.startsWith('eyt1.'));
  const payload = Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.deepEqual(Object.keys(JSON.parse(payload)).sort(), ['b', 'e']);
  for (const leak of ['Awa', 'Ngo', 'Douala', 'Yaoundé', 'seatNumber', 'customerName', 'phone']) {
    assert.ok(!token.includes(leak), `token must not contain ${leak}`);
  }
});

test('forged / tampered / expired tokens are rejected', () => {
  const token = signTicketToken('bus_1', { secret: SECRET, ttlSeconds: 60, nowMs: NOW })!;
  const [p, body, sig] = token.split('.');
  assert.equal(verifyTicketToken(`${p}.${body}.${sig.slice(0, -2)}xx`, { secret: SECRET, nowMs: NOW }), null);
  const evilBody = signTicketToken('bus_evil', { secret: SECRET, nowMs: NOW })!.split('.')[1];
  assert.equal(verifyTicketToken(`${p}.${evilBody}.${sig}`, { secret: SECRET, nowMs: NOW }), null);
  assert.equal(verifyTicketToken(token, { secret: SECRET, nowMs: NOW + 61_000 }), null);
  assert.equal(verifyTicketToken(token, { secret: 'wrong-secret', nowMs: NOW }), null);
});

// ── Validation decision matrix ──────────────────────────────────────────────

test('valid ticket exposes name and seat to the authorized scanner', () => {
  const d = decideTicketValidation(ticket(), scanner());
  assert.equal(d.ok, true);
  if (!d.ok) return;
  assert.deepEqual(d.passenger, { name: 'Awa Ngo', seat: '12', origin: 'Douala', destination: 'Yaoundé' });
});

test('cancelled and refunded tickets are denied', () => {
  for (const status of ['cancelled', 'refunded']) {
    const d = decideTicketValidation(ticket({ status }), scanner());
    assert.equal(d.ok, false);
    if (d.ok) continue;
    assert.equal(d.code, 'CANCELLED');
    assert.ok(!('passenger' in d));
  }
});

test('unpaid tickets are denied', () => {
  const d = decideTicketValidation(ticket({ paymentStatus: 'pending' }), scanner());
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.code, 'UNPAID');
});

test('a duplicate boarding attempt is denied and leaks no PII', () => {
  const d = decideTicketValidation(ticket({ checkedIn: true }), scanner());
  assert.equal(d.ok, false);
  if (d.ok) return;
  assert.equal(d.code, 'ALREADY_BOARDED');
  assert.equal(d.status, 409);
  assert.ok(!('passenger' in d));
});

test('wrong-agency scanners are denied and see no PII', () => {
  const d = decideTicketValidation(ticket(), scanner({ agencyIds: ['agency_B'] }));
  assert.equal(d.ok, false);
  if (d.ok) return;
  assert.equal(d.code, 'WRONG_AGENCY');
  assert.equal(d.status, 403);
  assert.ok(!('passenger' in d));
});

test('wrong-station scanners are denied', () => {
  const d = decideTicketValidation(ticket(), scanner({ stationId: 'station_2' }));
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.code, 'WRONG_STATION');
});

test('a ticket for another departure is denied', () => {
  const d = decideTicketValidation(ticket(), scanner({ expectedTripId: 'trip_2' }));
  assert.equal(d.ok, false);
  if (!d.ok) assert.equal(d.code, 'WRONG_TRIP');
});

test('admins (agencyIds "all") are not blocked by agency scope', () => {
  const d = decideTicketValidation(ticket(), scanner({ agencyIds: 'all', stationId: null }));
  assert.equal(d.ok, true);
});

test('station lock only applies when both sides declare a station', () => {
  const d = decideTicketValidation(ticket({ stationId: null }), scanner({ stationId: 'station_9' }));
  assert.equal(d.ok, true);
});

// ── The QR image must stay PII-free (regression guard) ──────────────────────

test('qr.png route encodes the token and no ticket PII', () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), 'src', 'app', 'api', 'tickets', '[ticketId]', 'qr.png', 'route.ts'),
    'utf8',
  );
  for (const field of ['customerName', 'passengerName', 'seatNumber', 'ticketCode', 'phone']) {
    assert.ok(!src.includes(field), `qr.png must not read ${field} into the QR`);
  }
  assert.match(src, /QRCode\.toBuffer\(token/);
});
