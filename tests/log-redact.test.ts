/**
 * log-redact.test.ts — PII masking regression tests (ITEM 4 log hygiene).
 * Pure helpers: no runtime, no network.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { maskEmail, maskPhone, redactPii, redactValue } from '../src/lib/log-redact';

// ─── maskEmail ───

test('maskEmail keeps first char + domain', () => {
  assert.equal(maskEmail('john.doe@gmail.com'), 'j***@gmail.com');
  assert.equal(maskEmail('a@b.co'), 'a***@b.co');
});

test('maskEmail returns non-emails verbatim', () => {
  assert.equal(maskEmail('not-an-email'), 'not-an-email');
  assert.equal(maskEmail('a@b'), 'a@b');
  assert.equal(maskEmail('@b.co'), '@b.co');
  assert.equal(maskEmail('trailing@'), 'trailing@');
});

// ─── maskPhone ───

test('maskPhone keeps the plus and last two digits', () => {
  const out = maskPhone('+237 6 71 23 45 67');
  assert.ok(out.startsWith('+'));
  assert.ok(out.endsWith('67'));
  assert.equal(out.replace(/\D/g, ''), '67');
});

test('maskPhone leaves short values untouched', () => {
  assert.equal(maskPhone('123'), '123');
});

// ─── redactPii ───

test('redactPii masks both emails and phone numbers in free text', () => {
  const out = redactPii('reach jane.doe@x.co or call +237 671 23 45 67');
  assert.ok(out.includes('j***@x.co'));
  assert.ok(!out.includes('jane.doe@x.co'));
  assert.ok(!out.includes('671 23 45 67'));
});

test('redactPii leaves empty and non-PII text untouched', () => {
  assert.equal(redactPii(''), '');
  assert.equal(redactPii('order A1 delivered'), 'order A1 delivered');
});

// ─── redactValue ───

test('redactValue recurses into objects and arrays', () => {
  const out = redactValue({
    email: 'boss@eatalyft.cm',
    phone: '+237 671 23 45 67',
    nested: { to: ['x@y.com', 'plain'] },
    id: 42,
  }) as Record<string, unknown>;
  assert.equal(out.email, 'b***@eatalyft.cm');
  assert.equal(out.id, 42);
  const nested = out.nested as { to: string[] };
  assert.equal(nested.to[0], 'x***@y.com');
  assert.equal(nested.to[1], 'plain');
});
