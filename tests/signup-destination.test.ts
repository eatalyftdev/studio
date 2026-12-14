import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getPostSignupDestination, normalizeSignupStatus } from '../src/lib/route-policy';
import { ROLE_CONFIG } from '../src/lib/auth/role-config';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

test('active signup lands on the canonical role dashboard', () => {
  for (const entry of Object.values(ROLE_CONFIG)) {
    assert.equal(getPostSignupDestination(entry.loginPath.split('/')[1], 'active'), entry.dashboardPath);
  }
});

test('pending signup uses a pending page only where the portal gates status', () => {
  assert.equal(getPostSignupDestination('agent', 'pending'), '/agent/pending');
  assert.equal(getPostSignupDestination('driver', 'pending'), '/driver/pending');
  assert.equal(getPostSignupDestination('agency', 'pending'), '/agency/dashboard');
  assert.equal(getPostSignupDestination('creator', 'pending_approval'), '/creator/dashboard');
  assert.equal(getPostSignupDestination('vendor', 'pending'), '/vendor/dashboard');
  assert.equal(getPostSignupDestination('hotel', 'pending_review'), '/hotel/dashboard');
  assert.equal(getPostSignupDestination('handyman', 'in_review'), '/handyman/dashboard');
  assert.equal(getPostSignupDestination('nanny', 'under_review'), '/nanny/dashboard');
});

test('KYC signup routes to the role KYC surface', () => {
  assert.equal(getPostSignupDestination('creator', 'kyc_required'), '/creator/kyc');
  assert.equal(getPostSignupDestination('customer', 'verification_required'), '/user/kyc');
});

test('role aliases resolve to the same canonical destination', () => {
  assert.equal(getPostSignupDestination('user'), '/user/dashboard');
  assert.equal(getPostSignupDestination('customer'), '/user/dashboard');
  assert.equal(getPostSignupDestination('store'), '/vendor/dashboard');
  assert.equal(getPostSignupDestination('station'), '/station/dashboard');
  assert.equal(getPostSignupDestination('sub_agent'), '/station/dashboard');
  assert.equal(getPostSignupDestination('accountant'), '/ledger/dashboard');
});

test('status normalisation is exhaustive and unknown values are active', () => {
  assert.equal(normalizeSignupStatus('active'), 'active');
  assert.equal(normalizeSignupStatus('pending'), 'pending');
  assert.equal(normalizeSignupStatus('pending_approval'), 'pending');
  assert.equal(normalizeSignupStatus('KYC_REQUIRED'), 'kyc');
  assert.equal(normalizeSignupStatus(null), 'active');
  assert.equal(normalizeSignupStatus('mystery'), 'active');
});

test('unknown roles fall back to the customer dashboard', () => {
  assert.equal(getPostSignupDestination('not-a-role'), '/user/dashboard');
  assert.equal(getPostSignupDestination(undefined), '/user/dashboard');
});

test('direct signup pages establish a session before navigating', () => {
  for (const page of [
    'src/app/agency/signup/page.tsx',
    'src/app/agency/signup/join/page.tsx',
    'src/app/creator/signup/page.tsx',
  ]) {
    const src = read(page);
    const session = src.indexOf('completeSignup(');
    const navigate = src.indexOf('router.replace(');
    assert.ok(session !== -1, `${page} must call the shared completeSignup helper`);
    assert.ok(navigate > session, `${page} must navigate only after the session exists`);
    assert.doesNotMatch(src, /router\.push\('\/agency\/dashboard'\)/, `${page} must not hardcode a dashboard`);
  }
});

test('API signup returns the canonical redirect and status', () => {
  const src = read('src/app/api/auth/signup/route.ts');
  assert.match(src, /status:\s*(?:status|effectiveStatus),\s*\n\s*redirectTo:\s*getPostSignupDestination\(role,\s*(?:status|effectiveStatus)\)/);
});
