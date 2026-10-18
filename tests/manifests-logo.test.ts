import assert from 'node:assert/strict';
import test from 'node:test';
import { sniffImageType, validateLogoUpload, initialsBadge, LOGO_MAX_BYTES } from '../src/lib/manifests/logo';
import { manifestsAllowlist, manifestsAllowedForAgency } from '../src/lib/manifests/flag';
import { isValidId } from '../src/lib/manifests/validate';

const bytes = (...b: number[]) => new Uint8Array(b);
const utf8 = (s: string) => new TextEncoder().encode(s);

const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46);
const GIF = bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);

test('sniffImageType detects real formats by magic bytes', () => {
  assert.equal(sniffImageType(PNG), 'png');
  assert.equal(sniffImageType(JPEG), 'jpeg');
  assert.equal(sniffImageType(GIF), 'gif');
  assert.equal(sniffImageType(utf8('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), 'svg');
  assert.equal(sniffImageType(utf8('\uFEFF  <?xml version="1.0"?><svg/>')), 'svg');
  assert.equal(sniffImageType(utf8('not an image at all')), 'unknown');
  assert.equal(sniffImageType(bytes(0x89)), 'unknown');
});

test('validateLogoUpload accepts PNG and JPEG', () => {
  assert.deepEqual(validateLogoUpload(PNG), { ok: true, detected: 'png' });
  assert.deepEqual(validateLogoUpload(JPEG), { ok: true, detected: 'jpeg' });
});

test('validateLogoUpload rejects empty, oversized, SVG and other types', () => {
  assert.equal(validateLogoUpload(bytes()).reason, 'EMPTY');
  assert.equal(validateLogoUpload(null).reason, 'EMPTY');
  const big = new Uint8Array(LOGO_MAX_BYTES + 1);
  big.set(PNG, 0);
  assert.equal(validateLogoUpload(big).reason, 'TOO_LARGE');
  assert.equal(validateLogoUpload(utf8('<svg/>')).reason, 'SVG_REJECTED');
  assert.equal(validateLogoUpload(GIF).reason, 'UNSUPPORTED_TYPE');
});

test('validateLogoUpload ignores filename/declared type (content decides)', () => {
  assert.equal(validateLogoUpload(utf8('<svg/>'), 10_000).ok, false);
  assert.equal(validateLogoUpload(JPEG, 10_000).detected, 'jpeg');
});

test('initialsBadge falls back safely', () => {
  assert.equal(initialsBadge('Eatalyft Express'), 'EE');
  assert.equal(initialsBadge('  '), 'EA');
  assert.equal(initialsBadge(''), 'EA');
});

test('manifestsAllowlist parses comma/space separated ids', () => {
  const prev = process.env.BUS_MANIFESTS_AGENCY_IDS;
  process.env.BUS_MANIFESTS_AGENCY_IDS = 'ag_a, ag_b  ag_c';
  try {
    assert.deepEqual(manifestsAllowlist(), ['ag_a', 'ag_b', 'ag_c']);
  } finally {
    if (prev === undefined) delete process.env.BUS_MANIFESTS_AGENCY_IDS;
    else process.env.BUS_MANIFESTS_AGENCY_IDS = prev;
  }
});

test('manifestsAllowedForAgency: empty off, list, `*`, master switch', () => {
  const prevFlag = process.env.BUS_MANIFESTS_ENABLED;
  const prevList = process.env.BUS_MANIFESTS_AGENCY_IDS;
  try {
    delete process.env.BUS_MANIFESTS_ENABLED;
    delete process.env.BUS_MANIFESTS_AGENCY_IDS;
    assert.equal(manifestsAllowedForAgency('ag_alpha'), false, 'empty allowlist is off for all');

    process.env.BUS_MANIFESTS_AGENCY_IDS = 'ag_alpha';
    assert.equal(manifestsAllowedForAgency('ag_alpha'), true);
    assert.equal(manifestsAllowedForAgency('ag_beta'), false);
    assert.equal(manifestsAllowedForAgency(null), false);

    process.env.BUS_MANIFESTS_AGENCY_IDS = '*';
    assert.equal(manifestsAllowedForAgency('ag_beta'), true, '`*` enables all');

    delete process.env.BUS_MANIFESTS_AGENCY_IDS;
    process.env.BUS_MANIFESTS_ENABLED = 'true';
    assert.equal(manifestsAllowedForAgency('ag_beta'), true);
  } finally {
    if (prevFlag === undefined) delete process.env.BUS_MANIFESTS_ENABLED;
    else process.env.BUS_MANIFESTS_ENABLED = prevFlag;
    if (prevList === undefined) delete process.env.BUS_MANIFESTS_AGENCY_IDS;
    else process.env.BUS_MANIFESTS_AGENCY_IDS = prevList;
  }
});

test('isValidId accepts url-safe ids and rejects junk', () => {
  assert.equal(isValidId('abcDEF123_-'), true);
  assert.equal(isValidId('a'.repeat(128)), true);
  assert.equal(isValidId('a'.repeat(129)), false);
  assert.equal(isValidId('has space'), false);
  assert.equal(isValidId('slash/id'), false);
  assert.equal(isValidId('../etc'), false);
  assert.equal(isValidId(''), false);
  assert.equal(isValidId(null), false);
  assert.equal(isValidId(42), false);
});
