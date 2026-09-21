/**
 * auth-fixes.test.ts — regression tests for FIXES.md (release hardening).
 * Pure-function coverage; Firestore race + lockout paths are verified by the
 * manual probes in FIXES.md (require emulator/live backends).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkPasswordStrength,
  passwordSchema,
  safeRedirectTarget,
  emailClaimId,
} from '../src/lib/auth/password';
import { emailClaimDocId, isAlreadyExistsError } from '../src/lib/auth/user-index';

// ─── Fix 1: weak passwords rejected ─────────────────────────────────────────

test('passwords shorter than 8 chars are rejected', () => {
  assert.equal(checkPasswordStrength('Ab1!').ok, false);
  assert.equal(passwordSchema.safeParse('Ab1!').success, false);
});

test('previously-accepted weak passwords are now rejected', () => {
  for (const weak of ['password123', 'aaaaaaaa', 'abcdefgh', '12345678', 'qwerty123', 'Password']) {
    assert.equal(checkPasswordStrength(weak).ok, false, weak);
    assert.equal(passwordSchema.safeParse(weak).success, false, weak);
  }
});

test('passwords with fewer than 3 char classes are rejected', () => {
  assert.equal(checkPasswordStrength('alllowercase1').ok, false); // lower+digit only
  assert.equal(checkPasswordStrength('ALLUPPERCASE!').ok, false); // upper+symbol only
});

test('strong passwords are accepted', () => {
  for (const strong of ['Tr@c3Ride!', 'Correct-Horse-9', 'MtnM0mo$237', 'xA9!qW2#z']) {
    assert.equal(checkPasswordStrength(strong).ok, true, strong);
    assert.equal(passwordSchema.safeParse(strong).success, true, strong);
  }
});

test('blocklisted passwords are rejected even with 3+ classes', () => {
  // 'Eatalyft123' has upper+lower+digit but is blocklisted
  assert.equal(checkPasswordStrength('Eatalyft123').ok, false);
});

// ─── Fix 2: deterministic claim ids ─────────────────────────────────────────

test('email claim ids are deterministic, lowercased, and slash-safe', () => {
  const a = emailClaimDocId('Driver@EataLyft.cm');
  assert.equal(a, emailClaimDocId('driver@eatalyft.cm'));
  assert.ok(!a.includes('/'), 'no raw slashes (Firestore doc-id safe)');
  assert.equal(emailClaimId('Driver@EataLyft.cm'), a, 'helper parity');
});

test('isAlreadyExistsError detects gRPC code 6 only', () => {
  assert.equal(isAlreadyExistsError({ code: 6 }), true);
  assert.equal(isAlreadyExistsError({ code: '6' }), false);
  assert.equal(isAlreadyExistsError({ code: 5 }), false);
  assert.equal(isAlreadyExistsError(new Error('x')), false);
});

// ─── Fix 4: redirect validation ─────────────────────────────────────────────

test('safe same-origin redirect targets pass through', () => {
  assert.equal(safeRedirectTarget('/driver/earnings'), '/driver/earnings');
  assert.equal(safeRedirectTarget('/user/dashboard?tab=rides'), '/user/dashboard?tab=rides');
});

test('open-redirect and junk targets are rejected', () => {
  assert.equal(safeRedirectTarget('//evil.com/phish'), null);
  assert.equal(safeRedirectTarget('https://evil.com'), null);
  assert.equal(safeRedirectTarget('/\\evil'), null);
  assert.equal(safeRedirectTarget(''), null);
  assert.equal(safeRedirectTarget(null), null);
  assert.equal(safeRedirectTarget(undefined), null);
  assert.equal(safeRedirectTarget('x'.repeat(501)), null);
});
