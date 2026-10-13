import { test } from 'node:test';
import assert from 'node:assert/strict';
import IORedis from 'ioredis';
import { getRedis, isRedisConfigured } from '../src/lib/redis/client';
import { safeGetJSON, safeSetJSON } from '../src/lib/redis/helpers';

/**
 * Redis-down resilience.
 *
 * Contract: missing/invalid Redis means degraded mode with a warning — never
 * a boot crash, never "no limit". Rate limits and IP blocks keep enforcing
 * per-instance through the memory fallback when Redis is unreachable
 * (ENOTFOUND / ETIMEDOUT / connection reset), and distribute through Redis
 * when it is healthy.
 *
 * These tests run with no REDIS_URL (or an unreachable one): both paths must
 * converge on the same degraded-but-enforcing behaviour.
 */

test('redis module never throws at import and reports unconfigured instead of crashing', () => {
  assert.equal(typeof isRedisConfigured(), 'boolean');
  // Must not throw even with no/broken config — degraded null, not a crash.
  const r = getRedis();
  assert.ok(r === null || typeof r.ping === 'function');
});

test('safe helpers degrade without Redis: null reads, memory writes, no throw', async () => {
  const key = `test:resilience:${Date.now()}`;
  const read = await safeGetJSON(key);
  assert.equal(read, null);
  const written = await safeSetJSON(key, '1', 60);
  assert.equal(written, true);
  // Memory mirror makes the write visible to reads while Redis is down.
  assert.equal(await safeGetJSON(key), '1');
});

test('invalid Redis host surfaces a catchable DNS/timeout error, never a boot crash', async () => {
  const bad = new IORedis('redis://invalid-host-that-does-not-exist.local:6390', {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
    retryStrategy: () => null,
    connectTimeout: 1500,
  });
  // Swallow the async error event; the rejection on ping is what we assert.
  bad.on('error', () => {});
  await assert.rejects(bad.ping(), (err: unknown) => {
    const msg = (err as Error).message || String(err);
    // DNS failure, timeout, or refused — any connection-family error proves
    // the failure is catchable (degraded path) rather than fatal.
    return /ENOTFOUND|ETIMEDOUT|ECONNREFUSED|connect|timeout|getaddrinfo|failed/i.test(msg);
  });
  bad.disconnect();
});

test('otp IP block still enforces after 3 failures with no Redis (memory fallback)', async () => {
  const { recordIpFailure } = await import('../src/lib/otp/abuse');
  const ip = `127.0.0.199-${Date.now()}`;
  const r1 = await recordIpFailure(ip);
  const r2 = await recordIpFailure(ip);
  const r3 = await recordIpFailure(ip);
  assert.equal(r1.blocked, false);
  assert.equal(r2.blocked, false);
  assert.equal(r3.blocked, true);
  assert.ok(r3.retryAfterSec > 0);
});
