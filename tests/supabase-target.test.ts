import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeKeyClaim,
  refFromHost,
  hostFromUrl,
  checkSupabaseTarget,
  targetCode,
  targetLines,
} from '../src/lib/supabase-target';

/**
 * The guard that catches a production build pointed at the wrong Supabase
 * project. URL and anon key are set independently, so a perfectly valid key
 * can sit beside an NXDOMAIN host and nothing notices until every read 503s.
 */

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (payload: Record<string, unknown>) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`;

const KEY = jwt({ ref: 'vcamnltdaavrqslhcblt', role: 'anon' });
const SERVICE_KEY = jwt({ ref: 'vcamnltdaavrqslhcblt', role: 'service_role' });
const OTHER_KEY = jwt({ ref: 'oiiysdiwbgmolqutghsy', role: 'anon' });

const UP = async () => true;
const DOWN = async () => false;

test('decodeKeyClaim reads ref and role from a Supabase JWT', () => {
  assert.deepEqual(decodeKeyClaim(KEY), { ref: 'vcamnltdaavrqslhcblt', role: 'anon', kind: 'jwt' });
  assert.equal(decodeKeyClaim(SERVICE_KEY).role, 'service_role');
});

test('decodeKeyClaim never throws on junk, and reports opaque keys distinctly', () => {
  assert.equal(decodeKeyClaim(undefined).kind, 'absent');
  assert.equal(decodeKeyClaim('   ').kind, 'absent');
  assert.equal(decodeKeyClaim('sb_publishable_abc123').kind, 'opaque');
  assert.equal(decodeKeyClaim('a.b').kind, 'opaque');
  assert.equal(decodeKeyClaim('a.b.c').kind, 'opaque', 'two dots but not decodable');
  assert.equal(decodeKeyClaim(jwt({ role: 'anon' })).ref, null, 'JWT with no ref claim');
});

test('refFromHost only accepts a bare <ref>.supabase.co', () => {
  assert.equal(refFromHost('vcamnltdaavrqslhcblt.supabase.co'), 'vcamnltdaavrqslhcblt');
  assert.equal(refFromHost('VCAMNLTDAAVRQSLHCBLT.SUPABASE.CO'), 'vcamnltdaavrqslhcblt');
  assert.equal(refFromHost('example.com'), null);
  assert.equal(refFromHost('supabase.co'), null, 'bare suffix has no ref');
  assert.equal(refFromHost('a.b.supabase.co'), null, 'nested host is not a project ref');
  assert.equal(refFromHost(''), null);
});

test('hostFromUrl returns a hostname and never throws', () => {
  assert.equal(hostFromUrl('https://vcamnltdaavrqslhcblt.supabase.co/'), 'vcamnltdaavrqslhcblt.supabase.co');
  assert.equal(hostFromUrl('not a url'), null);
  assert.equal(hostFromUrl(undefined), null);
});

test('matching URL + key + resolvable host passes', async () => {
  const c = await checkSupabaseTarget({
    url: 'https://vcamnltdaavrqslhcblt.supabase.co',
    anonKey: KEY,
    resolver: UP,
  });
  assert.equal(c.ok, true, targetCode(c));
  assert.deepEqual(c.reasons, ['ok']);
  assert.equal(c.hostRef, 'vcamnltdaavrqslhcblt');
  assert.equal(c.keyRef, 'vcamnltdaavrqslhcblt');
  assert.equal(c.keyRole, 'anon');
  assert.equal(c.dnsResolves, true);
});

test('URL ref different from key ref fails with ref-mismatch', async () => {
  // The production incident: URL on oiiysdiwbgmolqutghsy, key from another project.
  const c = await checkSupabaseTarget({
    url: 'https://oiiysdiwbgmolqutghsy.supabase.co',
    anonKey: KEY,
    resolver: DOWN,
  });
  assert.equal(c.ok, false);
  assert.ok(c.reasons.includes('ref-mismatch'), c.reasons.join(','));
  assert.ok(c.reasons.includes('host-unresolvable'), c.reasons.join(','));
  assert.equal(c.hostRef, 'oiiysdiwbgmolqutghsy');
  assert.equal(c.keyRef, 'vcamnltdaavrqslhcblt');
});

test('host that does not resolve fails even when the ref matches', async () => {
  const c = await checkSupabaseTarget({
    url: 'https://vcamnltdaavrqslhcblt.supabase.co',
    anonKey: KEY,
    resolver: DOWN,
  });
  assert.equal(c.ok, false);
  assert.deepEqual(c.reasons, ['host-unresolvable']);
  assert.equal(c.dnsResolves, false);
});

test('a non-Supabase host is reported as such rather than compared', async () => {
  const c = await checkSupabaseTarget({
    url: 'https://example.com',
    anonKey: KEY,
    resolver: UP,
  });
  assert.equal(c.ok, false);
  assert.deepEqual(c.reasons, ['url-host-not-supabase']);
  assert.equal(c.hostRef, null);
});

test('missing URL and missing key are both reported', async () => {
  const c = await checkSupabaseTarget({ resolver: UP });
  assert.equal(c.ok, false);
  assert.ok(c.reasons.includes('url-missing'));
  assert.ok(c.reasons.includes('key-missing'));
});

test('skipDns leaves dnsResolves null and does not add a reason', async () => {
  const c = await checkSupabaseTarget({
    url: 'https://vcamnltdaavrqslhcblt.supabase.co',
    anonKey: KEY,
    skipDns: true,
  });
  assert.equal(c.ok, true, targetCode(c));
  assert.equal(c.dnsResolves, null);
});

test('output never contains the key material', async () => {
  const c = await checkSupabaseTarget({
    url: 'https://vcamnltdaavrqslhcblt.supabase.co',
    anonKey: KEY,
    resolver: DOWN,
  });
  const serialised = JSON.stringify(c) + targetCode(c) + targetLines(c).join('\n');
  assert.equal(serialised.includes(KEY), false, 'raw JWT leaked');
  assert.equal(serialised.includes(KEY.split('.')[1]), false, 'JWT payload segment leaked');
  assert.equal(serialised.includes(SERVICE_KEY), false, 'service-role JWT leaked');
  // The bare hostname is public by definition (NEXT_PUBLIC_SUPABASE_URL is in
  // the client bundle), and admin status needs it to be actionable. The
  // scheme-qualified URL must not appear, and no key material at all.
  assert.equal(serialised.includes('https://vcamnltdaavrqslhcblt.supabase.co'), false, 'full URL leaked');
  assert.equal(serialised.includes('eyJ'), false, 'base64url material leaked');
  assert.ok(serialised.includes('vcamnltdaavrqslhcblt'));
});

test('targetCode is a stable, greppable token', async () => {
  const bad = await checkSupabaseTarget({ url: 'https://example.com', anonKey: KEY, resolver: UP });
  assert.equal(targetCode(bad), 'SUPABASE_TARGET:url-host-not-supabase');
  const good = await checkSupabaseTarget({
    url: 'https://vcamnltdaavrqslhcblt.supabase.co',
    anonKey: KEY,
    resolver: UP,
  });
  assert.equal(targetCode(good), 'SUPABASE_TARGET:ok');
});
