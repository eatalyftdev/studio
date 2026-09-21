/**
 * Phone OTP core (shared by request + verify routes).
 * Codes are sha256-hashed with a server pepper; 10-min TTL; 5 attempts;
 * single-use (deleted on success). Delivery via WhatsApp OTP template.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { sendOtpNotification } from '@/lib/notifications';

export function normalizePhone(raw: string): string {
  return raw.trim().replace(/^\+/, '').replace(/[\s\-()]/g, '');
}

function codeHash(phone: string, code: string): string {
  const pepper = process.env.ADMIN_SECRET ?? 'eatalyft-otp-pepper';
  return createHash('sha256').update(`${pepper}:${phone}:${code}`, 'utf8').digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

const docIdFor = (phone: string) => createHash('sha256').update(`otp:${phone}`, 'utf8').digest('hex');

export type OtpResult = { ok: true } | { ok: false; error: string; status: number };

export async function requestOtp(phone: string): Promise<OtpResult> {
  const db = getAdminFirestore();
  if (!db) return { ok: false, error: 'DB_OFFLINE', status: 503 };
  if (!/^\d{8,15}$/.test(phone)) return { ok: false, error: 'INVALID_PHONE', status: 400 };
  const code = String(Math.floor(100000 + Math.random() * 900000));
  try {
    await db.collection('otp_codes').doc(docIdFor(phone)).set({
      codeHash: codeHash(phone, code),
      expiresAt: new Date(Date.now() + 10 * 60_000),
      attempts: 0,
      createdAt: new Date(),
    });
    await sendOtpNotification(`otp:${phone}`, phone, code, 10);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: 'OTP_SEND_FAILED', status: 500 };
  }
}

export async function verifyOtp(phone: string, code: string): Promise<OtpResult & { verified?: boolean }> {
  const db = getAdminFirestore();
  if (!db) return { ok: false, error: 'DB_OFFLINE', status: 503 };
  const ref = db.collection('otp_codes').doc(docIdFor(phone));
  const snap = await ref.get().catch(() => null);
  const rec = snap?.exists
    ? (snap.data() as { codeHash: string; expiresAt: { toDate?: () => Date } | string; attempts: number })
    : null;
  if (!rec) return { ok: false, error: 'NO_CODE', status: 404 };
  const exp = typeof rec.expiresAt === 'string' ? new Date(rec.expiresAt).getTime() : (rec.expiresAt?.toDate?.().getTime?.() ?? 0);
  if (Date.now() > exp || (rec.attempts ?? 0) >= 5) {
    await ref.delete().catch(() => {});
    return { ok: false, error: 'CODE_EXPIRED', status: 410 };
  }
  if (!safeEqual(codeHash(phone, code), rec.codeHash)) {
    await ref.update({ attempts: (rec.attempts ?? 0) + 1 }).catch(() => {});
    return { ok: false, error: 'WRONG_CODE', status: 401 };
  }
  await ref.delete().catch(() => {});
  try {
    await db.collection('verified_phones').doc(docIdFor(phone)).set({ phone, verifiedAt: new Date() });
  } catch {
    // best-effort receipt
  }
  return { ok: true, verified: true };
}
