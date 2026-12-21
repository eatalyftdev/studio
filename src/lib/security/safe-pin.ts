import crypto from 'node:crypto';

export const SAFE_PIN_MAX_ATTEMPTS = 3;
export const SAFE_PIN_LOCKOUT_MS = 30_000;
const SAFE_PIN_ITERATIONS = 210_000;

export function hashSafePin(pin: string, saltHex: string): string {
  return crypto.pbkdf2Sync(pin, Buffer.from(saltHex, 'hex'), SAFE_PIN_ITERATIONS, 32, 'sha256').toString('hex');
}

export function verifySafePinHash(pin: string, saltHex: string, storedHash: string): boolean {
  if (!/^\d{4,6}$/.test(pin) || !/^[a-f0-9]{32,}$/i.test(saltHex) || !/^[a-f0-9]{64}$/i.test(storedHash)) return false;
  const candidate = Buffer.from(hashSafePin(pin, saltHex), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}
