/**
 * prompt-manager.test.ts — Phase 5 pure-logic tests (queue order, guards, cooldowns).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isCriticalUI, markDismissed, markDone, pickPrompt, type Eligibility, type PromptMemory,
} from '../src/lib/prompts/manager';

const ALL_OFF: Eligibility = { cookie: false, install: false, notify: false, location: false };
const MEM: PromptMemory = { dismissedAt: {}, done: [] };

test('cookie wins over everything on first visit', () => {
  const eligible: Eligibility = { ...ALL_OFF, cookie: true, install: true, notify: true, location: true };
  assert.equal(pickPrompt(eligible, MEM, '/'), 'cookie');
});

test('order after cookie: install, then notify, then location', () => {
  assert.equal(pickPrompt({ ...ALL_OFF, install: true }, MEM, '/'), 'install');
  assert.equal(pickPrompt({ ...ALL_OFF, install: true, notify: true }, markDone(MEM, 'install'), '/'), 'notify');
  assert.equal(pickPrompt({ ...ALL_OFF, location: true }, MEM, '/'), 'location');
});

test('critical UI suppresses everything', () => {
  const eligible: Eligibility = { cookie: true, install: true, notify: true, location: true };
  for (const path of ['/checkout', '/signup', '/signup/phone', '/kyc/return', '/profile/verify', '/food/pay/123', '/hotel/camera']) {
    assert.equal(pickPrompt(eligible, MEM, path), null, path);
  }
  assert.equal(pickPrompt(eligible, MEM, '/', { formDirty: true }), null);
  assert.equal(pickPrompt(eligible, MEM, '/', { keyboardOpen: true }), null);
  assert.equal(isCriticalUI('/verify/otp'), true);
});

test('dismissal cooldowns and done memory suppress re-asks', () => {
  const now = Date.now();
  const dismissed = markDismissed(MEM, 'install', now);
  assert.equal(pickPrompt({ ...ALL_OFF, install: true }, dismissed, '/', undefined, now + 1000), null);
  assert.equal(pickPrompt({ ...ALL_OFF, install: true }, dismissed, '/', undefined, now + 8 * 24 * 3600_000), 'install');
  assert.equal(pickPrompt({ ...ALL_OFF, notify: true }, markDone(MEM, 'notify'), '/'), null);
});
