import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MavianceClient,
  MavianceError,
  normalizeMavianceStatus,
  verifyMavianceWebhookSignature,
} from '../src/lib/maviance/client';
import { createHmac } from 'node:crypto';

const config = {
  apiBaseUrl: 'https://maviance.sandbox.test/s3p',
  publicKey: 'test-public',
  secretKey: 'test-secret',
  webhookSecret: 'callback-secret',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('Maviance mints OAuth2 token once and reuses it for API calls', async () => {
  let now = 1_000_000;
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/oauth/token')) {
      return jsonResponse({ access_token: 'test-jwt', token_type: 'Bearer', expires_in: 3600 });
    }
    return jsonResponse({ status: 'OK', version: '3.2.0' });
  };
  const client = new MavianceClient(config, fetcher, () => now);

  await client.ping();
  await client.getMerchants();

  assert.equal(calls.filter((c) => c.url.endsWith('/oauth/token')).length, 1);
  assert.equal(calls[1].init?.headers && (calls[1].init?.headers as Record<string, string>).Authorization, 'Bearer test-jwt');
  assert.equal(calls[2].init?.headers && (calls[2].init?.headers as Record<string, string>).Authorization, 'Bearer test-jwt');
  assert.equal(calls[1].url, 'https://maviance.sandbox.test/s3p/v2/ping');
  now += 3_550_000;
  await client.ping();
  assert.equal(calls.filter((c) => c.url.endsWith('/oauth/token')).length, 2, 'token refreshes 60 seconds before expiry');
});

test('Maviance quote and collect use documented request shapes', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/oauth/token')) return jsonResponse({ access_token: 'jwt', expires_in: 3600 });
    if (url.endsWith('/v2/quotestd')) return jsonResponse({ quoteId: 'Q-1', priceLocalCur: 5000, localCur: 'XAF' });
    if (url.endsWith('/v2/collectstd')) return jsonResponse({ ptn: 'PTN-1', status: 'PENDING', trid: 'STG-1' });
    return jsonResponse({});
  };
  const client = new MavianceClient(config, fetcher);

  const quote = await client.quote('PAY-ITEM-1', 5000);
  assert.equal(quote.quoteId, 'Q-1');
  const collection = await client.collect({
    quoteId: quote.quoteId,
    serviceNumber: '237670000000',
    customerPhonenumber: '237670000000',
    trid: 'STG-1',
  });
  assert.equal(collection.ptn, 'PTN-1');
  assert.equal(collection.status, 'PENDING');
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), {
    payItemId: 'PAY-ITEM-1',
    amount: 5000,
  });
  assert.deepEqual(JSON.parse(String(calls[2].init?.body)), {
    quoteId: 'Q-1',
    serviceNumber: '237670000000',
    customerPhonenumber: '237670000000',
    trid: 'STG-1',
  });
});

test('Maviance rejects invalid quote and collection inputs', async () => {
  const client = new MavianceClient(config, async () => jsonResponse({ access_token: 'jwt', expires_in: 3600 }));
  assert.throws(() => client.quote('', 100), (e) => e instanceof MavianceError && e.code === 'INVALID_QUOTE_INPUT');
  assert.throws(() => client.quote('item', 1.5), (e) => e instanceof MavianceError && e.code === 'INVALID_QUOTE_INPUT');
  assert.throws(() => client.collect({ quoteId: '', serviceNumber: '237670000000', trid: 'ref' }), (e) => e instanceof MavianceError && e.code === 'INVALID_COLLECTION_INPUT');
});

test('Maviance callback signature verifies exact raw body', () => {
  const raw = '{"timestamp":"2026-12-08 12:00:00","trid":"STG-1","errorCode":"0","status":"SUCCESS"}';
  const signature = createHmac('sha1', config.webhookSecret).update(raw).digest('hex');
  assert.equal(verifyMavianceWebhookSignature(raw, signature, config.webhookSecret), true);
  assert.equal(verifyMavianceWebhookSignature(raw + ' ', signature, config.webhookSecret), false);
  assert.equal(verifyMavianceWebhookSignature(raw, 'bad', config.webhookSecret), false);
  assert.equal(verifyMavianceWebhookSignature(raw, signature, undefined), false);
});

test('Maviance statuses normalize without treating pending as success', () => {
  assert.equal(normalizeMavianceStatus('SUCCESS'), 'success');
  assert.equal(normalizeMavianceStatus('ERRORED'), 'failed');
  assert.equal(normalizeMavianceStatus('REVERSED'), 'reversed');
  assert.equal(normalizeMavianceStatus('PENDING'), 'pending');
});


test('Maviance static master data is cached for 24 hours', async () => {
  let now = 10_000;
  let merchantCalls = 0;
  const fetcher = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/oauth/token')) return jsonResponse({ access_token: 'jwt', expires_in: 3600 });
    if (url.endsWith('/v2/merchant')) {
      merchantCalls += 1;
      return jsonResponse([{ merchant: 'CMMTNMOMO' }]);
    }
    return jsonResponse([]);
  };
  const client = new MavianceClient(config, fetcher, () => now);
  await client.getMerchants();
  await client.getMerchants();
  assert.equal(merchantCalls, 1);
  now += 24 * 60 * 60 * 1000 + 1;
  await client.getMerchants();
  assert.equal(merchantCalls, 2);
});
