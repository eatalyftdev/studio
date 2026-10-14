import assert from 'node:assert/strict';
import test from 'node:test';
import { requiresTtl, safeSetJSON, safeGetJSON } from '../src/lib/redis/helpers';

test('ordinary cache keys require a TTL', () => {
  assert.equal(requiresTtl('eatalyft:dev:fx:rates'), true);
  assert.equal(requiresTtl('eatalyft:dev:rides:surge:Z1'), true);
});

test('persistent families are whitelisted (cod + geo index)', () => {
  assert.equal(requiresTtl('eatalyft:dev:logistics:cod:COURIER1'), false);
  assert.equal(requiresTtl('eatalyft:dev:geo:index'), false);
});

test('writes without TTL are rejected unless whitelisted', async () => {
  assert.equal(await safeSetJSON('eatalyft:dev:test:notll', { a: 1 }), false);
  assert.equal(await safeSetJSON('eatalyft:dev:test:withttl', { a: 1 }, 60), true);
  assert.equal(await safeSetJSON('eatalyft:dev:logistics:cod:T1', 5, undefined as unknown as number).catch(() => 'threw'), true);
});

test('TTL writes round-trip through the fallback cache', async () => {
  await safeSetJSON('eatalyft:dev:test:roundtrip', { n: 42 }, 60);
  assert.deepEqual(await safeGetJSON('eatalyft:dev:test:roundtrip'), { n: 42 });
});
