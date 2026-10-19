import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { LOGO_MAX_BYTES, sniffImageType, validateLogoUpload } from '../src/lib/manifests/logo';

const bytes = (...b: number[]) => new Uint8Array(b);
const utf8 = (s: string) => new TextEncoder().encode(s);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);

const ROUTE = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'api', 'agency', 'logo', 'route.ts'), 'utf8');
const SERVER = fs.readFileSync(path.join(process.cwd(), 'src', 'lib', 'manifests', 'server.ts'), 'utf8');
const PROFILE = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'agency', 'profile', 'page.tsx'), 'utf8');

test('a spoofed SVG is rejected by content, not extension/MIME', () => {
  const svg = utf8('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  assert.equal(sniffImageType(svg), 'svg');
  assert.deepEqual(validateLogoUpload(svg), { ok: false, detected: 'svg', reason: 'SVG_REJECTED' });
  // Even if the browser declares image/png, the bytes decide.
  assert.equal(validateLogoUpload(svg, LOGO_MAX_BYTES).ok, false);
});

test('an oversized logo is rejected (even with a valid PNG signature)', () => {
  const big = new Uint8Array(LOGO_MAX_BYTES + 1);
  big.set(PNG, 0);
  assert.deepEqual(validateLogoUpload(big), { ok: false, detected: 'unknown', reason: 'TOO_LARGE' });
});

test('the upload route is manager-only and validates + re-encodes', () => {
  assert.match(ROUTE, /isAgencyManager\(/);
  assert.match(ROUTE, /canAccessAgency\(/);
  assert.match(ROUTE, /validateLogoUpload\(/);
  assert.match(ROUTE, /import\('sharp'\)/);
  assert.match(ROUTE, /contentType:\s*'image\/png'/);
  assert.match(ROUTE, /getPublicUrl/);
  assert.match(ROUTE, /logoUrl:\s*url/);
  assert.match(ROUTE, /rateLimitConfig/);
});

test('the manifest consumer only ever uses a real PNG/JPEG', () => {
  // Defense-in-depth: bytes downloaded from `logoUrl` are re-sniffed.
  assert.match(SERVER, /sniffImageType\(buf\)/);
  assert.match(SERVER, /kind !== 'png' && kind !== 'jpeg'/);
});

test('the profile editor prefers the validated logo route', () => {
  assert.match(PROFILE, /\/api\/agency\/logo/);
  assert.ok(
    PROFILE.indexOf('/api/agency/logo') < PROFILE.indexOf('uploadFile(file, \'agencies\''),
    'validated route must be attempted before the legacy uploader',
  );
});
