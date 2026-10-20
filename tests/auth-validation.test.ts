import assert from 'node:assert/strict';
import test from 'node:test';
import { authApiError, firebaseAuthError } from '../src/lib/auth/auth-errors';
import {
  agencySignupSchema,
  agentSignupSchema,
  authValidation,
  creatorSignupSchema,
  handymanSignupSchema,
  hotelSignupSchema,
  nannySignupSchema,
  vendorSignupSchema,
} from '../src/lib/auth/signup-schemas';

const validVendor = {
  ownerName: 'Ada Nkeng',
  businessName: 'Ada Market',
  email: 'ada@example.com',
  phoneNumber: '+237 677 000 000',
  city: 'Douala',
  address: 'Rue 12, Bonapriso',
  businessType: 'restaurant',
  password: 'Strong12',
};

test('every signup form schema emits English and French messages', () => {
  const cases = [
    [vendorSignupSchema, {}],
    [hotelSignupSchema, {}],
    [handymanSignupSchema, {}],
    [nannySignupSchema, {}],
    [agentSignupSchema, {}],
    [creatorSignupSchema, {}],
    [agencySignupSchema, {}],
  ] as const;

  for (const [factory, input] of cases) {
    const en = factory(false).safeParse(input);
    const fr = factory(true).safeParse(input);
    assert.equal(en.success, false);
    assert.equal(fr.success, false);
    const enMessage = en.success ? '' : en.error.issues[0]?.message ?? '';
    const frMessage = fr.success ? '' : fr.error.issues[0]?.message ?? '';
    assert.ok(enMessage.length > 0);
    assert.ok(frMessage.length > 0);
    assert.notEqual(enMessage, frMessage);
  }
});

test('valid payloads pass in both languages', () => {
  assert.equal(vendorSignupSchema(false).safeParse(validVendor).success, true);
  assert.equal(vendorSignupSchema(true).safeParse(validVendor).success, true);
  assert.equal(
    creatorSignupSchema(false).safeParse({
      fullName: 'Ada Nkeng',
      email: 'ada@example.com',
      password: 'Strong12',
      handle: '@ada',
      platform: 'instagram',
    }).success,
    true,
  );
});

test('password rules are localised', () => {
  const weak = { ...validVendor, password: 'short' };
  const en = vendorSignupSchema(false).safeParse(weak);
  const fr = vendorSignupSchema(true).safeParse(weak);
  assert.match(en.success ? '' : en.error.issues[0].message, /8 characters/);
  assert.match(fr.success ? '' : fr.error.issues[0].message, /8 caractères/);
});

test('validation dictionary has French and English for each key', () => {
  const en = authValidation(false);
  const fr = authValidation(true);
  assert.notEqual(en.required, fr.required);
  assert.notEqual(en.email, fr.email);
  assert.notEqual(en.phone, fr.phone);
  assert.notEqual(en.select, fr.select);
});

test('Firebase errors are localised and never echoed raw', () => {
  assert.match(firebaseAuthError('auth/invalid-credential', false), /Invalid email or password/);
  assert.match(firebaseAuthError('auth/invalid-credential', true), /invalide/);
  assert.doesNotMatch(firebaseAuthError('auth/unknown-thing', true), /unknown-thing/);
});

test('API errors map to friendly localised copy', () => {
  assert.match(authApiError('An account with this email already exists.', false), /already exists/);
  assert.match(authApiError('An account with this email already exists.', true), /existe déjà/);
  assert.doesNotMatch(authApiError('stack trace: secret failure', false), /secret failure/);
  assert.match(authApiError('boom', false, 503), /Something went wrong/);
  assert.match(authApiError('boom', true, 429), /Trop de tentatives/);
});
