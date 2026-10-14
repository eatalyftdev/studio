import assert from 'node:assert/strict';
import test from 'node:test';
import { buildManifest, occupancy, type ManifestTicketInput } from '../src/lib/manifests/grouping';
import { scopeManifestForRole } from '../src/lib/manifests/policy';

function ticket(over: Partial<ManifestTicketInput> & { id: string }): ManifestTicketInput {
  return {
    seatNumber: '1A',
    customerName: 'Test Rider',
    customerPhone: '+237600000000',
    ticketCode: `T-${over.id}`,
    paymentMethod: 'mtn',
    amountXaf: 5000,
    paymentStatus: 'paid',
    ...over,
  };
}

const ONLINE = (id: string, seat = '1A'): ManifestTicketInput =>
  ticket({ id, seatNumber: seat, bookedBy: 'cust-1', bookedByRole: 'customer' });

test('paid online + confirmed offline included; pending/failed/cancelled/refunded excluded', () => {
  const build = buildManifest([
    ONLINE('a', '2'),
    ticket({ id: 'b', paymentStatus: 'paid', subAgentId: 'sub-1', subAgentName: 'Sub One' }),
    ticket({ id: 'c', paymentStatus: 'pending' }),
    ticket({ id: 'd', paymentStatus: 'failed' }),
    ticket({ id: 'e', paymentStatus: 'paid', bookingStatus: 'cancelled' }),
    ticket({ id: 'f', paymentStatus: 'unpaid', status: 'refunded' }),
    // Cash at counter, confirmed by a seller behind it.
    ticket({ id: 'g', paymentStatus: 'unpaid', subAgentId: 'sub-1', subAgentName: 'Sub One', paymentMethod: 'cash' }),
  ], 'agency-1');
  assert.equal(build.sold, 3);
  assert.equal(build.excludedCount, 4);
});

test('groups: one section per sub-agent, Online + Back office last', () => {
  const build = buildManifest([
    ONLINE('a'),
    ticket({ id: 'b', subAgentId: 'sub-2', subAgentName: 'Zed Agent', paymentStatus: 'paid', paymentMethod: 'cash' }),
    ticket({ id: 'c', subAgentId: 'sub-1', subAgentName: 'Amy Agent', paymentStatus: 'paid', paymentMethod: 'cash' }),
    ticket({ id: 'd', bookedBy: 'agency-1', bookedByRole: 'agency_manager', paymentStatus: 'paid', paymentMethod: 'cash' }),
  ], 'agency-1');
  const titles = build.groups.map((g) => g.title);
  assert.deepEqual(titles, ['Amy Agent', 'Zed Agent', 'Back office', 'Online (Eatalyft app)']);
});

test('rows sorted by seat; totals equal the sum of rows', () => {
  const build = buildManifest([
    ONLINE('a', '12'),
    ONLINE('b', '3'),
    ticket({ id: 'c', subAgentId: 'sub-1', subAgentName: 'Sub', paymentStatus: 'paid', paymentMethod: 'cash', amountXaf: 7000 }),
  ], 'agency-1');
  const online = build.groups.find((g) => g.key === 'online')!;
  assert.deepEqual(online.tickets.map((r) => r.seat), ['3', '12']);
  const rowSum = build.groups.flatMap((g) => g.tickets).reduce((n, r) => n + r.amountXaf, 0);
  assert.equal(build.totals.grand, rowSum);
  assert.equal(build.totals.grand, 5000 + 5000 + 7000);
  const agentSum = build.totals.perAgent.reduce((n, a) => n + a.total, 0);
  const methodSum = build.totals.perMethod.reduce((n, m) => n + m.total, 0);
  assert.equal(agentSum, build.totals.grand);
  assert.equal(methodSum, build.totals.grand);
});

test('amounts are whole XAF integers (floored, never negative)', () => {
  const build = buildManifest([ticket({ id: 'a', paymentStatus: 'paid', amountXaf: 4999.99 })], 'agency-1');
  assert.equal(build.totals.grand, 4999);
  for (const r of build.groups[0].tickets) assert.ok(Number.isInteger(r.amountXaf) && r.amountXaf >= 0);
});

test('occupancy math: sold/free/pct', () => {
  assert.deepEqual(occupancy(35, 70), { free: 35, pct: 50 });
  assert.deepEqual(occupancy(0, 0), { free: 0, pct: 0 });
  assert.deepEqual(occupancy(80, 70), { free: 0, pct: 114 });
});

test('sub-agent scoping: full list, own amounts only', () => {
  const build = buildManifest([
    ONLINE('a'),
    ticket({ id: 'b', subAgentId: 'sub-1', subAgentName: 'Sub One', paymentStatus: 'paid', paymentMethod: 'cash', amountXaf: 6000 }),
  ], 'agency-1');
  const scoped = scopeManifestForRole(build, { role: 'subagent', agencyId: 'agency-1', subagentId: 'sub-1', station: null });
  // Passenger list intact (boarding needs names).
  assert.equal(scoped.groups.flatMap((g) => g.tickets).length, 2);
  const onlineRow = scoped.groups.flatMap((g) => g.tickets).find((r) => r.ticketId === 'a')!;
  assert.equal(onlineRow.amountXaf, 0);
  assert.equal(onlineRow.method, '—');
  assert.ok(onlineRow.name.length > 0, 'name stays visible for boarding');
  const ownRow = scoped.groups.flatMap((g) => g.tickets).find((r) => r.ticketId === 'b')!;
  assert.equal(ownRow.amountXaf, 6000);
  assert.equal(scoped.totals.grand, 6000);
});

test('manager and admin see everything unredacted', () => {
  const build = buildManifest([ONLINE('a')], 'agency-1');
  for (const role of ['manager', 'admin'] as const) {
    const scoped = scopeManifestForRole(build, { role, agencyId: 'agency-1', subagentId: null, station: null });
    assert.equal(scoped.totals.grand, 5000);
  }
});
