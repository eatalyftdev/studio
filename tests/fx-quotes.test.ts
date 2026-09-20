import assert from 'node:assert/strict';
import test from 'node:test';
import { signQuotePayload, verifySignedQuote } from '../src/lib/fx/quotes';
import type { SignedFxQuote } from '../src/lib/fx/types';

const SECRET = 'test-quote-secret-please-ignore';
process.env.FX_QUOTE_SECRET = SECRET;
delete process.env.ADMIN_SECRET;

function makeQuote(overrides: Partial<SignedFxQuote> = {}): SignedFxQuote {
  const unsigned = {
    quoteId: 'q-test-1',
    from: 'USD',
    to: 'XAF',
    amountMinor: 10000,
    quotedMinor: 602500,
    rateUsed: 602.5,
    marketRate: 602.5,
    spreadPercent: 0,
    fixedFeeMinor: 0,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    ...overrides,
  };
  const { signature: _drop, ...rest } = unsigned as SignedFxQuote & { signature?: string };
  void _drop;
  return { ...rest, signature: signQuotePayload(rest, SECRET) };
}

test('sign/verify round-trip accepts a fresh quote', () => {
  const q = makeQuote();
  assert.deepEqual(verifySignedQuote(q), { valid: true });
});

test('tampering with any field breaks the signature', () => {
  const q = makeQuote();
  assert.equal(verifySignedQuote({ ...q, quotedMinor: q.quotedMinor + 1 }).valid, false);
  assert.equal(verifySignedQuote({ ...q, to: 'EUR' }).reason, 'BAD_SIGNATURE');
});

test('expired quotes are rejected', () => {
  const q = makeQuote({ expiresAt: new Date(Date.now() - 1000).toISOString() });
  assert.deepEqual(verifySignedQuote(q), { valid: false, reason: 'EXPIRED' });
});

test('wrong secret fails verification', () => {
  const q = makeQuote();
  process.env.FX_QUOTE_SECRET = 'different-secret';
  try {
    assert.equal(verifySignedQuote(q).valid, false);
  } finally {
    process.env.FX_QUOTE_SECRET = SECRET;
  }
});

test('missing secret reports not-configured', () => {
  const q = makeQuote();
  delete process.env.FX_QUOTE_SECRET;
  try {
    assert.deepEqual(verifySignedQuote(q), { valid: false, reason: 'QUOTE_NOT_CONFIGURED' });
  } finally {
    process.env.FX_QUOTE_SECRET = SECRET;
  }
});
