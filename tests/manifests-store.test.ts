import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const STORE = path.join(process.cwd(), 'src', 'lib', 'manifests', 'store.ts');
const src = fs.readFileSync(STORE, 'utf8');

test('manifest persistence is Firestore-only', () => {
  assert.ok(src.includes('getAdminFirestore'), 'store must use the admin Firestore accessor');
  assert.ok(!/supabase/i.test(src), 'store must not reference Supabase');
  assert.ok(src.includes('runTransaction('), 'version allocation + idempotency must be transactional');
  assert.ok(src.includes('bus_manifest_hashes'), 'same-data generates must collapse');
  assert.ok(src.includes('bus_manifest_counters'), 'versions must be allocated monotonically');
});

test('PDF chunks stay under the Firestore document limit', () => {
  const m = src.match(/PDF_CHUNK_BYTES\s*=\s*([\d*\s]+);/);
  assert.ok(m, 'chunk size must be declared');
  const bytes = m[1].split('*').map((s) => Number(s.trim())).reduce((a, b) => a * b, 1);
  assert.ok(bytes > 0 && bytes < 1024 * 1024, `chunk size ${bytes} must be below 1 MiB`);
});

test('download tokens are short-lived, bound to one manifest, and expire', async () => {
  process.env.MANIFEST_PDF_SECRET = 'test-manifest-pdf-secret-value';
  const { signManifestPdfToken, verifyManifestPdfToken, manifestPdfUrl } = await import(
    '../src/lib/manifests/store'
  );

  const token = signManifestPdfToken('MNF-abc', 1_700_000_000_000);
  assert.ok(token, 'token must be minted when a secret exists');
  assert.equal(verifyManifestPdfToken('MNF-abc', token, 1_700_000_000_000), true);
  assert.equal(verifyManifestPdfToken('MNF-abc', token, 1_700_000_000_000 + 121_000), false, 'expired token rejected');
  assert.equal(verifyManifestPdfToken('MNF-other', token, 1_700_000_000_000), false, 'token is bound to the manifest id');
  assert.equal(verifyManifestPdfToken('MNF-abc', token + 'x', 1_700_000_000_000), false, 'tampered token rejected');
  assert.equal(verifyManifestPdfToken('MNF-abc', null, 1_700_000_000_000), false);

  const url = manifestPdfUrl('MNF-abc', token);
  assert.match(url, /^\/api\/bus\/manifests\/MNF-abc\/file\?t=/);

  delete process.env.MANIFEST_PDF_SECRET;
  assert.equal(signManifestPdfToken('MNF-abc'), null, 'no secret must fail closed');
  assert.equal(verifyManifestPdfToken('MNF-abc', token, 1_700_000_000_000), false);
  assert.equal(verifyManifestPdfToken('MNF-abc', token, 1_700_000_000_000), false);
});

test('the file route is token-gated and streams bytes', () => {
  const file = fs.readFileSync(
    path.join(process.cwd(), 'src/app/api/bus/manifests/[manifestId]/file/route.ts'),
    'utf8',
  );
  assert.ok(file.includes('verifyManifestPdfToken'));
  assert.ok(file.includes('loadManifestPdf'));
  assert.ok(file.includes('serverRateLimit'));
  assert.ok(file.includes("'Content-Type': 'application/pdf'"));
  assert.ok(file.includes('private, no-store'));
});
