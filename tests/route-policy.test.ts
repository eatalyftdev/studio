import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPublicMarketingPath,
  isPublicTrackingPath,
  isProtectedPath,
  canAccessPanel,
  evaluateAccess,
  classifyRoute,
  isAuthPage,
  isRoleAuthEntryPath,
  requiresAuth,
} from '../src/lib/route-policy';
import { ACTIVE_SERVICES, getActiveAppRoutes } from '../src/lib/services-config';

/**
 * Public/app split — the contract behind "marketing pages are open, app pages
 * require a session".
 *
 * These three modules used to disagree (public-routes.ts called /bus public
 * while the middleware protected it). This test pins them together so a new
 * service page cannot slip onto the wrong side.
 */

test('customer login and registration routes are public auth entries', () => {
  for (const path of ['/user/login', '/user/signup', '/vendor/signup', '/driver/signup']) {
    assert.equal(isAuthPage(path), true, `${path} must be an auth entry`);
    assert.equal(requiresAuth(path), false, `${path} must remain accessible to guests`);
  }
  assert.equal(isRoleAuthEntryPath('/user/signup'), true);
  assert.equal(isRoleAuthEntryPath('/user/dashboard'), false);
});

test('marketing hub + service pages are public', () => {
  for (const p of ['/services', '/services/bus', '/services/food', '/services/hotel-service']) {
    assert.equal(isPublicMarketingPath(p), true, `${p} must be public marketing`);
    assert.equal(isProtectedPath(p), false, `${p} must not be protected`);
  }
});

test('tracking is the ONE public app route', () => {
  assert.equal(isPublicTrackingPath('/track'), true);
  assert.equal(isPublicTrackingPath('/track/Ab3Xy9Zq'), true);
  // Everything else under the app umbrella stays protected.
  assert.equal(isPublicTrackingPath('/bus'), false);
});

test('app pages are protected, panel pages are too', () => {
  for (const p of ['/bus', '/food', '/games', '/wallet', '/profile', '/parcel']) {
    assert.equal(isProtectedPath(p), true, `${p} must be protected`);
    assert.equal(isPublicMarketingPath(p), false, `${p} must not be public marketing`);
  }
  for (const p of ['/admin/dashboard', '/vendor/dashboard', '/driver/dashboard']) {
    assert.equal(isProtectedPath(p), true, `${p} must be protected`);
  }
});

test('guest product pages are public (no session)', () => {
  // /esim and /gift-cards are browsable without sign-in (Task 2 whitelist).
  for (const p of ['/esim', '/gift-cards']) {
    assert.equal(isProtectedPath(p), false, `${p} must not be protected`);
    assert.equal(classifyRoute(p), 'public', `${p} must classify public`);
  }
});

test('classification agrees with the auth policy', () => {
  // Anything the middleware protects must not classify as public chrome, and
  // anything public must not be protected. (A third state, `panel`, is always
  // protected too.)
  for (const p of ['/bus', '/food', '/games', '/hotels', '/wallet', '/profile']) {
    assert.equal(isProtectedPath(p), true, p);
    assert.notEqual(classifyRoute(p), 'public', `${p} classified public but is protected`);
  }
  for (const p of ['/services', '/services/bus', '/track', '/about', '/blog', '/esim', '/gift-cards']) {
    assert.equal(isProtectedPath(p), false, p);
    assert.equal(classifyRoute(p), 'public', `${p} should classify public`);
  }
});

test('every active service app route is protected', () => {
  const appRoutes = getActiveAppRoutes();
  assert.ok(appRoutes.length > 5, 'expected several app routes from the service registry');
  for (const route of appRoutes) {
    assert.equal(isProtectedPath(route), true, `service app route ${route} must be protected`);
  }
  assert.ok(ACTIVE_SERVICES.every((s) => isPublicMarketingPath(`/services/${s.marketingSlug}`) || isPublicMarketingPath('/services')));
});

test('customers can reach customer-facing service panels, wrong roles cannot', () => {
  // Panels that double as customer flows (/shop removed in consolidation).
  for (const p of ['/handyman/dashboard', '/nanny/dashboard', '/creator/dashboard']) {
    assert.equal(canAccessPanel('customer', p), true, `customer should reach ${p}`);
  }
  // A driver must not reach the admin panel or the customer wallet.
  assert.equal(canAccessPanel('driver', '/admin/users'), false);
  assert.equal(canAccessPanel('driver', '/vendor/dashboard'), false);
});

test('guard order: no session → role login; wrong role → 403, never a login page', () => {
  const noSession = evaluateAccess({ pathname: '/admin/dashboard', session: null });
  assert.deepEqual(noSession, {
    type: 'login',
    loginPath: '/admin/login',
    redirectTo: '/admin/dashboard',
  });

  const wrongRole = evaluateAccess({ pathname: '/admin/dashboard', session: { role: 'customer' } });
  assert.equal(wrongRole.type, 'forbidden', 'authenticated wrong-role must be forbidden, not login');

  const ok = evaluateAccess({ pathname: '/admin/dashboard', session: { role: 'admin' } });
  assert.equal(ok.type, 'allow');
});