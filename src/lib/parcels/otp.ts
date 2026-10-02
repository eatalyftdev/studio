/**
 * EataLyft Parcels — delivery OTP (pure, unit-tested).
 *
 * The 6-digit code is shown to the recipient and entered by the agent at
 * handover. ONLY the SHA-256 hex hash is stored (parcels.delivery_otp_hash /
 * Supabase mirror) — the code itself never touches the database.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

export function generateDeliveryOtp(): { code: string; hash: string } {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  return { code, hash: hashDeliveryOtp(code) };
}

export function hashDeliveryOtp(code: string): string {
  return createHash('sha256').update(code.trim(), 'utf8').digest('hex');
}

/** Timing-safe comparison of a presented code against the stored hash. */
export function verifyDeliveryOtp(code: string, hash: string): boolean {
  if (!code || !hash) return false;
  const a = Buffer.from(hashDeliveryOtp(code), 'hex');
  const b = Buffer.from(hash.trim(), 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
