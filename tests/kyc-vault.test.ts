import assert from 'node:assert/strict';
import test from 'node:test';
import { decryptSecret, encryptSecret, maskSecret } from '../src/lib/kyc/credentials';
import { issueUnlockToken, verifyUnlockToken } from '../src/lib/integrations/unlock';

process.env.KYC_MASTER_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
process.env.ADMIN_SECRET = 'test-admin-secret-for-unlock-tokens';

test('AES-256-GCM round-trips secrets', () => {
  const enc = encryptSecret('didit_live_supersecret');
  assert.notEqual(enc, 'didit_live_supersecret');
  assert.match(enc, /^v1:/);
  assert.equal(decryptSecret(enc), 'didit_live_supersecret');
});

test('ciphertexts are randomized (same plaintext, different output)', () => {
  assert.notEqual(encryptSecret('x'), encryptSecret('x'));
});

test('wrong master key fails closed', () => {
  const enc = encryptSecret('shh');
  process.env.KYC_MASTER_KEY = 'ff'.repeat(32);
  try {
    assert.throws(() => decryptSecret(enc));
  } finally {
    process.env.KYC_MASTER_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
  }
});

test('corrupt envelopes rejected', () => {
  assert.throws(() => decryptSecret('nope'), /envelope/);
  assert.throws(() => decryptSecret('v1:AAAA:BBBB'), /envelope/);
});

test('masking shows last 4 only', () => {
  assert.equal(maskSecret('didit_live_1234'), '••••1234');
  assert.equal(maskSecret(''), '••••');
});

test('unlock token verifies for the bound uid', () => {
  const tok = issueUnlockToken('admin-1');
  assert.equal(verifyUnlockToken('admin-1', tok), true);
});

test('unlock token rejects wrong uid, tampering, garbage', () => {
  const tok = issueUnlockToken('admin-1');
  assert.equal(verifyUnlockToken('admin-2', tok), false);
  assert.equal(verifyUnlockToken('admin-1', `${tok}x`), false);
  assert.equal(verifyUnlockToken('admin-1', 'garbage'), false);
  assert.equal(verifyUnlockToken('admin-1', ''), false);
});

test('unlock token expiry is enforced', () => {
  // Issue "20 minutes ago" by stubbing time, then verify in the present.
  const realNow = Date.now;
  let tok = '';
  try {
    Date.now = () => realNow() - 20 * 60_000;
    tok = issueUnlockToken('admin-1');
  } finally {
    Date.now = realNow;
  }
  assert.equal(verifyUnlockToken('admin-1', tok), false);
});
