import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxoPlatformClient } from '../src/lib/boxo/boxo.client';

const originalFetch = globalThis.fetch;
const originalEnv = {
  BOXO_PLATFORM_URL: process.env.BOXO_PLATFORM_URL,
  BOXO_CLIENT_ID: process.env.BOXO_CLIENT_ID,
  BOXO_CLIENT_SECRET: process.env.BOXO_CLIENT_SECRET,
};

function configure() {
  process.env.BOXO_PLATFORM_URL = 'https://boxo.example.test';
  process.env.BOXO_CLIENT_ID = 'host_test';
  process.env.BOXO_CLIENT_SECRET = 'example-value-not-a-credential';
}

test('Direct Connect uses the documented token-pair contract and no Basic header', async () => {
  configure();
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(JSON.stringify({ token: 'miniapp-token', refresh_token: 'miniapp-refresh' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const client = new BoxoPlatformClient();
    const response = await client.connect({
      client_id: 'host_test',
      app_id: 'app_verified',
      user_data: {
        reference: 'firebase-user-1',
        email: 'verified@example.com',
        first_name: 'Ada',
      },
    });
    assert.deepEqual(response, { token: 'miniapp-token', refresh_token: 'miniapp-refresh' });
    assert.equal(requestUrl, 'https://boxo.example.test/api/v1/connect/');
    const headers = new Headers(requestInit?.headers);
    assert.equal(headers.has('Authorization'), false);
    assert.deepEqual(JSON.parse(String(requestInit?.body)), {
      client_id: 'host_test',
      app_id: 'app_verified',
      user_data: {
        reference: 'firebase-user-1',
        email: 'verified@example.com',
        first_name: 'Ada',
      },
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('consent revoke uses URL-encoded query parameters and POST', async () => {
  configure();
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const client = new BoxoPlatformClient();
    const result = await client.revokeConsent({
      appId: 'app_verified',
      userReference: 'user/with space',
    });
    assert.deepEqual(result, { status: 'ok' });
    const url = new URL(requestUrl);
    assert.equal(url.pathname, '/api/v1/accounts/consent/revoke/');
    assert.equal(url.searchParams.get('client_id'), 'host_test');
    assert.equal(url.searchParams.get('app_id'), 'app_verified');
    assert.equal(url.searchParams.get('user_reference'), 'user/with space');
    assert.equal(requestInit?.method, 'POST');
    assert.equal(requestInit?.body, undefined);
    assert.equal(new Headers(requestInit?.headers).has('Authorization'), false);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('Direct Connect can use the Boxo example field when sandbox confirms it', async () => {
  configure();
  const previousField = process.env.BOXO_CONNECT_USER_FIELD;
  process.env.BOXO_CONNECT_USER_FIELD = 'user';
  let requestBody: unknown;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    requestBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ token: 'miniapp-token', refresh_token: 'miniapp-refresh' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const client = new BoxoPlatformClient();
    await client.connect({
      client_id: 'host_test',
      app_id: 'app_verified',
      user_data: { reference: 'firebase-user-1' },
    });
    assert.deepEqual(requestBody, {
      client_id: 'host_test',
      app_id: 'app_verified',
      user: { reference: 'firebase-user-1' },
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (previousField === undefined) delete process.env.BOXO_CONNECT_USER_FIELD;
    else process.env.BOXO_CONNECT_USER_FIELD = previousField;
  }
});
