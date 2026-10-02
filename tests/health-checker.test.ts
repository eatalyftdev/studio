import assert from 'node:assert/strict';
import test from 'node:test';

const KEYS = [
  'NOTCHPAY_PUBLIC_KEY',
  'NOTCHPAY_WEBHOOK_HASH',
  'MESOMB_APPLICATION_KEY',
  'MESOMB_ACCESS_KEY',
  'MESOMB_SECRET_KEY',
] as const;

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const saved: Record<string, string | undefined> = {};
  for (const k of [...KEYS, 'NOTCHPAY_API_BASE', 'MESOMB_API_BASE']) saved[k] = process.env[k];
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return fn().finally(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

function stubFetch(impl: (url: string) => Promise<unknown>) {
  const real = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (url: any) => {
    calls.push(String(url));
    return impl(String(url));
  }) as unknown as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = real; } };
}

const CONFIGURED = {
  NOTCHPAY_PUBLIC_KEY: 'pk_live_123',
  NOTCHPAY_WEBHOOK_HASH: 'whsec_123',
  MESOMB_APPLICATION_KEY: 'app_123',
  MESOMB_ACCESS_KEY: 'acc_123',
  MESOMB_SECRET_KEY: 'sec_123',
};

test('gateway health probes the network: 401 means reachable, not down', async () => {
  const { checkPayments } = await import('../src/lib/health-checker');
  const { calls, restore } = stubFetch(async () => ({ ok: false, status: 401 }));
  try {
    await withEnv(CONFIGURED, async () => {
      const r = await checkPayments();
      assert.equal(r.status, 'up', `expected up, got ${r.status}: ${r.message}`);
      assert.match(String(r.message), /live|reachable/);
      assert.ok(calls.length >= 2, `expected probes to both providers, saw ${calls.length}`);
    });
  } finally {
    restore();
  }
});

test('gateway health goes down when providers are unreachable', async () => {
  const { checkPayments } = await import('../src/lib/health-checker');
  const { restore } = stubFetch(async () => { throw new Error('ECONNREFUSED'); });
  try {
    await withEnv(CONFIGURED, async () => {
      const r = await checkPayments();
      assert.equal(r.status, 'down');
      assert.match(String(r.message), /unreachable|No payment gateway/);
    });
  } finally {
    restore();
  }
});

test('gateway health reports 5xx as down', async () => {
  const { checkPayments } = await import('../src/lib/health-checker');
  const { restore } = stubFetch(async () => ({ ok: false, status: 503 }));
  try {
    await withEnv(CONFIGURED, async () => {
      const r = await checkPayments();
      assert.equal(r.status, 'down');
    });
  } finally {
    restore();
  }
});

test('missing keys short-circuit without any network call', async () => {
  const { checkPayments } = await import('../src/lib/health-checker');
  const { calls, restore } = stubFetch(async () => ({ ok: true, status: 200 }));
  try {
    await withEnv(
      {
        NOTCHPAY_PUBLIC_KEY: 'your-key-here',
        NOTCHPAY_WEBHOOK_HASH: 'replace-me',
        MESOMB_APPLICATION_KEY: undefined,
        MESOMB_ACCESS_KEY: undefined,
        MESOMB_SECRET_KEY: undefined,
      },
      async () => {
        const r = await checkPayments();
        assert.equal(r.status, 'down');
        assert.match(String(r.message), /No payment gateway configured/);
        assert.equal(calls.length, 0, 'must not probe when keys are absent');
      }
    );
  } finally {
    restore();
  }
});