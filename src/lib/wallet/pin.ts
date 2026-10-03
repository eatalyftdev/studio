/**
 * EataLyft Wallet — transaction PIN (server-only).
 *
 * A short numeric PIN (4–6 digits) confirms high-risk moves (transfers,
 * withdrawals). bcrypt-hashed (cost 12, matching the v2 auth policy) in
 * users/{uid}.txnPinHash. Plaintext PINs never touch the database or logs.
 *
 * Abuse: every WRONG attempt calls recordIpFailure(ip) — 3 fails → 5h IP
 * block (shared OTP/abuse rule). Success resets the counter.
 */
import bcrypt from 'bcryptjs';

const PIN_RE = /^\d{4,6}$/;

export function isValidPinShape(pin: string): boolean {
  return PIN_RE.test(pin);
}

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, 12);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  if (!pin || !hash) return false;
  try {
    return await bcrypt.compare(pin, hash);
  } catch {
    return false;
  }
}
