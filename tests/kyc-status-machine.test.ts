import assert from 'node:assert/strict';
import test from 'node:test';
import { mapProviderStatus, mayTransition } from '../src/lib/kyc/types';

test('maps every documented Didit status (exact docs strings)', () => {
  assert.equal(mapProviderStatus('Not Started'), 'PENDING');
  assert.equal(mapProviderStatus('In Progress'), 'PENDING');
  assert.equal(mapProviderStatus('Approved'), 'VERIFIED');
  assert.equal(mapProviderStatus('Declined'), 'REJECTED');
  assert.equal(mapProviderStatus('In Review'), 'IN_REVIEW');
  assert.equal(mapProviderStatus('Awaiting User'), 'PENDING');
  assert.equal(mapProviderStatus('Resubmitted'), 'PENDING');
  assert.equal(mapProviderStatus('Abandoned'), 'EXPIRED');
  assert.equal(mapProviderStatus('Expired'), 'EXPIRED');
  assert.equal(mapProviderStatus('Kyc Expired'), 'EXPIRED');
});

test('normalizes UPPER_CASE decision variants (defensive)', () => {
  assert.equal(mapProviderStatus('APPROVED'), 'VERIFIED');
  assert.equal(mapProviderStatus('DECLINED'), 'REJECTED');
  assert.equal(mapProviderStatus('IN_REVIEW'), 'IN_REVIEW');
  assert.equal(mapProviderStatus('KYC_EXPIRED'), 'EXPIRED');
});

test('unknown/empty input degrades to PENDING (never throws)', () => {
  assert.equal(mapProviderStatus('Something New'), 'PENDING');
  assert.equal(mapProviderStatus(''), 'PENDING');
  assert.equal(mapProviderStatus(null), 'PENDING');
  assert.equal(mapProviderStatus(undefined), 'PENDING');
});

test('VERIFIED downgrade guard: only explicit terminal loss allowed', () => {
  assert.equal(mayTransition('VERIFIED', 'VERIFIED'), true);
  assert.equal(mayTransition('VERIFIED', 'REJECTED'), true);
  assert.equal(mayTransition('VERIFIED', 'EXPIRED'), true);
  assert.equal(mayTransition('VERIFIED', 'PENDING'), false);
  assert.equal(mayTransition('VERIFIED', 'IN_REVIEW'), false);
  assert.equal(mayTransition('VERIFIED', 'NOT_STARTED'), false);
});

test('non-verified states transition freely', () => {
  assert.equal(mayTransition('PENDING', 'IN_REVIEW'), true);
  assert.equal(mayTransition('IN_REVIEW', 'VERIFIED'), true);
  assert.equal(mayTransition('REJECTED', 'PENDING'), true);
  assert.equal(mayTransition('EXPIRED', 'PENDING'), true);
  assert.equal(mayTransition('NOT_STARTED', 'PENDING'), true);
});
