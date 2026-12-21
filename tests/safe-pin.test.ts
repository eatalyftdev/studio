import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { hashSafePin, verifySafePinHash } from '../src/lib/security/safe-pin';

test('Safe PIN verifier accepts the configured PIN', () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashSafePin('4826', salt);
  assert.equal(verifySafePinHash('4826', salt, hash), true);
});

test('Safe PIN verifier rejects an incorrect PIN', () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashSafePin('4826', salt);
  assert.equal(verifySafePinHash('4827', salt, hash), false);
});

test('Safe PIN verifier rejects malformed PINs and salts', () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashSafePin('4826', salt);
  assert.equal(verifySafePinHash('482', salt, hash), false);
  assert.equal(verifySafePinHash('4826', 'bad-salt', hash), false);
  assert.equal(verifySafePinHash('4826', salt, 'not-a-hash'), false);
});

test('Safe PIN verifier is salted', () => {
  const saltA = crypto.randomBytes(16).toString('hex');
  const saltB = crypto.randomBytes(16).toString('hex');
  assert.notEqual(hashSafePin('4826', saltA), hashSafePin('4826', saltB));
});
