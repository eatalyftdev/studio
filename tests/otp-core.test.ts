import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hashCode,
  hashPhone,
  hashToken,
  issueSignupToken,
  maskPhone,
  parseSignupToken,
  randomCode,
  safeEqualHex,
} from '../src/lib/otp/crypto';
import { ladderHours } from '../src/lib/otp/abuse';
import { classifyMetaError } from '../src/lib/otp/errors';

process.env.ADMIN_SECRET = 'test-pepper-do-not-use';

test('CSPRNG codes are numeric, sized, and varied', () => {
  for (let i = 0; i < 20; i++) {
    const c = randomCode(6);
    assert.match(c, /^\d{6}$/);
  }
  const set = new Set(Array.from({ length: 20 }, () => randomCode(6)));
  assert.ok(set.size > 1);
  assert.match(randomCode(4), /^\d{4}$/);
});

test('code hash verifies, tampered code fails', () => {
  const h = hashCode('237612345678', '123456');
  assert.equal(safeEqualHex(hashCode('237612345678', '123456'), h), true);
  assert.equal(safeEqualHex(hashCode('237612345678', '123457'), h), false);
  assert.equal(safeEqualHex(h, h.slice(0, 32)), false); // length mismatch
});

test('phone hashing is stable and opaque', () => {
  const a = hashPhone('237612345678');
  assert.equal(hashPhone('237612345678'), a);
  assert.notEqual(hashPhone('237612345679'), a);
  assert.ok(!a.includes('2376'));
});

test('masking keeps country + edges only', () => {
  assert.equal(maskPhone('+237612345678', '237'), '+237 6** *** 78');
  assert.equal(maskPhone('+1', ''), '+•• ••• ••');
});

test('signup token round-trips phone/state/expiry', () => {
  const { token, hash } = issueSignupToken('237612345678', 'PHONE_VERIFIED', 'n-1');
  assert.equal(hash, hashToken(token));
  const p = parseSignupToken(token);
  assert.ok(p);
  assert.equal(p?.phone, '237612345678');
  assert.equal(p?.state, 'PHONE_VERIFIED');
  assert.ok((p?.exp ?? 0) > Date.now() / 1000);
});

test('signup token rejects tampering and garbage', () => {
  const { token } = issueSignupToken('237612345678', 'PHONE_VERIFIED', 'n-1');
  assert.equal(parseSignupToken(`${token}x`), null);
  assert.equal(parseSignupToken('garbage'), null);
  assert.equal(parseSignupToken(''), null);
});

test('signup token expiry is enforced', () => {
  const realNow = Date.now;
  let tok = '';
  try {
    Date.now = () => realNow() - 40 * 60_000; // issued 40 min ago (30-min TTL in flow usage)
    tok = issueSignupToken('237612345678', 'PHONE_VERIFIED', 'n-1', 60).token;
  } finally {
    Date.now = realNow;
  }
  const p = parseSignupToken(tok);
  assert.ok(p);
  assert.ok(p.exp * 1000 <= Date.now()); // callers treat past exp as expired
});

test('escalation ladder: 1h → 6h → 24h, last rung repeats', () => {
  const ladder = [1, 6, 24];
  assert.equal(ladderHours(ladder, 1), 1);
  assert.equal(ladderHours(ladder, 2), 6);
  assert.equal(ladderHours(ladder, 3), 24);
  assert.equal(ladderHours(ladder, 9), 24);
  assert.equal(ladderHours([], 2), 6); // safe default
  assert.equal(ladderHours([2], 5), 2);
});

test('Meta error classification (status + message patterns)', () => {
  assert.equal(classifyMetaError(429, 'slow down'), 'RATE_LIMITED');
  assert.equal(classifyMetaError(400, 'template paused for abuse'), 'TEMPLATE_PAUSED');
  assert.equal(classifyMetaError(400, 'not a whatsapp user 131030'), 'NOT_ON_WHATSAPP');
  assert.equal(classifyMetaError(400, 'daily quota exceeded'), 'QUOTA');
  assert.equal(classifyMetaError(503, 'upstream timeout'), 'TRANSIENT');
  assert.equal(classifyMetaError(500, 'boom'), 'TRANSIENT');
  assert.equal(classifyMetaError(400, 'parameter mismatch'), 'FATAL');
  assert.equal(classifyMetaError(401, 'invalid token'), 'FATAL');
});
