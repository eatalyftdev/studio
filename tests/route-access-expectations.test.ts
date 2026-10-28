/**
 * Cross-check that scripts/route-access-expectations.mjs stays in sync with
 * src/lib/route-policy.ts (the single route-policy module).
 *
 * Every (route, role) cell below is evaluated both ways and must agree.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expectedFor } from '../scripts/route-access-expectations.mjs';
import { evaluateAccess } from '../src/lib/route-policy';

function expectedType(d: ReturnType<typeof evaluateAccess>): string {
  switch (d.type) {
    case 'public': return 'public';
    case 'allow': return 'allow';
    case 'login': return 'login';
    case 'forbidden': return 'blocked';
    case 'redirect': return 'redirect';
    case 'change-password': return 'allow';
    default:
      throw new Error(`unexpected decision type ${d.type}`);
  }
}

const ROLES: (string | null)[] = [
  null, 'customer', 'vendor', 'agency', 'sub_agent', 'agent', 'creator', 'hotel',
  'realtor', 'handyman', 'nanny', 'superadmin', 'accountant', 'dispatch',
  'staff', 'driver',
];

const ROUTES = [
  // public
  '/', '/about', '/contact', '/faq', '/blog', '/tracking', '/gift-cards',
  '/esim', '/services', '/services/bus-service', '/services/hotel-service',
  '/services/gift-cards-service', '/privacy', '/terms', '/forgot-password',
  '/verify-email', '/verify',
  // auth pages
  '/user/login', '/vendor/login', '/admin/login', '/hotel/login',
  // user app (customer area)
  '/user/dashboard', '/user/services', '/user/services/handyman',
  '/user/settings', '/notifications', '/wallet',
  // app routes
  '/bus', '/parcel', '/ride', '/food', '/games', '/hotels',
  // panels
  '/handyman/dashboard', '/nanny/dashboard', '/creator/dashboard',
  '/vendor/dashboard', '/admin/dashboard', '/admin/change-password',
  '/agency/dashboard', '/driver/dashboard', '/agent/dashboard',
  '/realtor/dashboard', '/station/dashboard', '/dispatch/dashboard',
  '/ledger/dashboard', '/staff/dashboard',
  // public dynamic-prefix marketing tail
  '/services/nothing-here-xyz',
];

test('expectations table matches route-policy.evaluateAccess', () => {
  for (const route of ROUTES) {
    for (const role of ROLES) {
      const expected = expectedFor(role, route);
      const actual = expectedType(
        evaluateAccess({ pathname: route, session: role ? { role } : null }),
      );
      assert.equal(actual, expected, `${role ?? 'anonymous'} on ${route}: expected ${expected} got ${actual}`);
    }
  }
});
