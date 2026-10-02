import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeTicket,
  parseQrPayload,
  QrParseError,
  reconciliationFlag,
} from '../src/lib/bus/tickets';
import { canAccessAgency } from '../src/lib/bus/agency-scope';

test('v2 QR parses all segments', () => {
  const out = parseQrPayload({
    qrPayload: JSON.stringify({
      bookingId: 'T-123',
      agencyId: 'AG1',
      stationId: 'ST9',
      tripId: 'TR5',
    }),
  });
  assert.deepEqual(out, { ticketId: 'T-123', agencyId: 'AG1', stationId: 'ST9', tripId: 'TR5' });
});

test('v1 raw ticket id passes through', () => {
  assert.deepEqual(parseQrPayload({ ticketId: '  T-7 ' }), {
    ticketId: 'T-7',
    agencyId: null,
    stationId: null,
    tripId: null,
  });
  assert.deepEqual(parseQrPayload({ qrPayload: 'T-RAW-1' }), {
    ticketId: 'T-RAW-1',
    agencyId: null,
    stationId: null,
    tripId: null,
  });
});

test('empty / malformed QR throws INVALID_QR', () => {
  assert.throws(() => parseQrPayload({}), QrParseError);
  assert.throws(() => parseQrPayload({ qrPayload: '{"nope":1}' }), QrParseError);
});

test('reconciliation flags unboarded and cash mismatch', () => {
  assert.equal(
    reconciliationFlag({ ticketsSold: 10, ticketsBoarded: 10, grossSalesMinor: 50000, cashCollectedMinor: 50000 }),
    'ok'
  );
  assert.equal(
    reconciliationFlag({ ticketsSold: 10, ticketsBoarded: 7, grossSalesMinor: 50000, cashCollectedMinor: 50000 }),
    'unboarded'
  );
  assert.equal(
    reconciliationFlag({ ticketsSold: 10, ticketsBoarded: 10, grossSalesMinor: 50000, cashCollectedMinor: 42000 }),
    'cash_mismatch'
  );
  // No cash figure reported → boarding alone decides.
  assert.equal(
    reconciliationFlag({ ticketsSold: 4, ticketsBoarded: 4, grossSalesMinor: 20000 }),
    'ok'
  );
});

test('seller normalization unifies both ticket write paths', () => {
  const a = normalizeTicket({
    bookedBy: 'u1', bookedByRole: 'sub_agent', subAgentId: 'u1',
    subAgentName: 'Awa', totalCharge: 5500, paymentStatus: 'paid',
    paymentMethod: 'wallet', checkedIn: true, tripId: 't1', stationId: 's1',
  });
  assert.equal(a.sellerId, 'u1');
  assert.equal(a.channel, 'wallet');
  assert.equal(a.paid, true);
  assert.equal(a.boarded, true);

  const b = normalizeTicket({
    agentId: 'u2', agencyManagerId: 'm1', bookedByAgent: true,
    amount: 3000, paymentStatus: 'paid', checkedIn: false, tripId: 't2',
  });
  assert.equal(b.sellerId, 'u2');
  assert.equal(b.channel, 'cash');
  assert.equal(b.amountMinor, 3000);

  const c = normalizeTicket({ status: 'cancelled', amount: 1000 });
  assert.equal(c.cancelled, true);
  assert.equal(c.sellerId, null);
});

test('agency scope: members see own agency, admins see all, others nothing', () => {
  assert.equal(
    canAccessAgency({ uid: 'm1', role: 'agency_manager', agencyIds: ['AG1'] }, 'AG1'),
    true
  );
  assert.equal(
    canAccessAgency({ uid: 'm1', role: 'agency_manager', agencyIds: ['AG1'] }, 'AG2'),
    false // cross-agency read must fail
  );
  assert.equal(
    canAccessAgency({ uid: 'a', role: 'admin', agencyIds: 'all' }, 'ANY'),
    true
  );
  assert.equal(
    canAccessAgency({ uid: 'x', role: '', agencyIds: [] }, 'AG1'),
    false
  );
  assert.equal(
    canAccessAgency({ uid: 'm1', role: 'agency_manager', agencyIds: ['AG1'] }, ''),
    false
  );
});
