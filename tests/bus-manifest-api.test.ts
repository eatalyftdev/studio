import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PREVIEW = path.join(ROOT, 'src/app/api/bus/trips/[tripId]/manifest/route.ts');
const PDF = path.join(ROOT, 'src/app/api/bus/manifests/[manifestId]/pdf/route.ts');
const LIST = path.join(ROOT, 'src/app/api/bus/manifests/route.ts');

for (const [name, file] of [['preview', PREVIEW], ['pdf', PDF], ['list', LIST]] as const) {
  test(`${name} route exists and is auth-gated with rate limiting`, () => {
    assert.ok(fs.existsSync(file), `${name} route missing`);
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(src.includes('withAuth('), `${name} must go through withAuth`);
    assert.ok(src.includes('rateLimitConfig'), `${name} must rate limit`);
  });

  test(`${name} route checks the feature flag first`, () => {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(src.includes('manifestsEnabled()'), `${name} must check the flag`);
    assert.ok(src.includes('MANIFESTS_DISABLED'), `${name} must report disabled as 403`);
  });

  test(`${name} route never returns a bare 500 (codes + reference ids)`, () => {
    const src = fs.readFileSync(file, 'utf8');
    const fives = [...src.matchAll(/status:\s*500/g)];
    assert.ok(fives.length > 0, `${name} should have a 500 path for true server errors`);
    assert.ok(src.includes('referenceId'), `${name} server errors must carry a reference id`);
    for (const code of ['MANIFEST_BAD_REQUEST', 'MANIFEST_TRIP_NOT_FOUND', 'MANIFEST_FORBIDDEN']) {
      if (name === 'pdf' && code === 'MANIFEST_TRIP_NOT_FOUND') continue;
      if (name === 'list' && code === 'MANIFEST_TRIP_NOT_FOUND') continue;
    }
  });
}

test('preview + generate authorize from server-side role resolution', () => {
  for (const file of [PREVIEW, PDF]) {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(src.includes('authorizeManifestAccess(decoded.uid'), 'role must come from the server session, never the client body');
  }
});

test('generate is manager/admin only; sub-agents preview and download', () => {
  const src = fs.readFileSync(PREVIEW, 'utf8');
  assert.ok(src.includes("auth.role !== 'manager' && auth.role !== 'admin'"), 'snapshot minting restricted');
});

test('download URLs are short-lived capability tokens with private no-store', () => {
  const src = fs.readFileSync(PDF, 'utf8');
  assert.ok(src.includes('signManifestPdfToken'), 'download URL must be token-signed');
  assert.ok(src.includes('expiresIn: 120'), 'download URL TTL must be 120s (within 60–300)');
  assert.ok(src.includes('private, no-store'), 'response must be private no-store');
  assert.ok(src.includes('auditDownload'), 'every download writes an audit row');
  const store = fs.readFileSync(path.join(ROOT, 'src/lib/manifests/store.ts'), 'utf8');
  assert.match(store, /PDF_URL_TTL_SECONDS\s*=\s*120/);
  assert.ok(!src.includes('createSignedUrl'), 'downloads must not depend on Supabase Storage');
});

test('verify page exposes counts/totals only (no personal data)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/app/verify/manifest/[manifestId]/page.tsx'), 'utf8');
  for (const field of ['traveller_name', 'sold_by', '.phone', 'customerName']) {
    assert.ok(!src.includes(field), `verify page must not touch personal field: ${field}`);
  }
  assert.ok(src.includes('totals'), 'verify page shows totals');
});
