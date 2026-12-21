import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { handleCors } from '@/lib/api-auth';
import { hashSafePin, verifySafePinHash, SAFE_PIN_LOCKOUT_MS, SAFE_PIN_MAX_ATTEMPTS } from '@/lib/security/safe-pin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function resolveUid(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(bearer);
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  const uid = await resolveUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'Firestore unavailable' }, { status: 503 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const action = String(body?.action || 'set');
  const secRef = db.doc(`users/${uid}/security/credentials`);
  const now = Date.now();

  if (action === 'set') {
    const pin = String(body?.pin || '').trim();
    if (!/^\d{4,6}$/.test(pin)) {
      return NextResponse.json({ error: 'Safe PIN must be 4 to 6 digits.' }, { status: 400 });
    }
    const existing = await secRef.get();
    if (existing.exists && existing.data()?.hasPin) {
      return NextResponse.json({ error: 'PIN_ALREADY_SET', message: 'Use the change PIN flow to replace your existing PIN.' }, { status: 409 });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashSafePin(pin, salt);
    await secRef.set({
      uid,
      pinAlgorithm: 'PBKDF2-SHA256',
      pinIterations: 210000,
      pinSalt: salt,
      pinHash,
      hasPin: true,
      biometricEnabled: Boolean(body?.biometricEnabled ?? false),
      biometricType: String(body?.biometricType || 'none'),
      failedAttempts: 0,
      lockoutUntil: 0,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    await db.doc(`users/${uid}`).set({
      hasSafePin: true,
      biometricEnabled: Boolean(body?.biometricEnabled ?? false),
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    return NextResponse.json({ ok: true, hasSafePin: true, pinStorage: 'salted-one-way-verifier' });
  }

  if (action === 'change') {
    const currentPin = String(body?.currentPin || '').trim();
    const newPin = String(body?.newPin || '').trim();
    if (!/^\\d{4,6}$/.test(currentPin) || !/^\\d{4,6}$/.test(newPin)) {
      return NextResponse.json({ error: 'INVALID_PIN_FORMAT' }, { status: 400 });
    }
    if (currentPin === newPin) return NextResponse.json({ error: 'NEW_PIN_MUST_DIFFER' }, { status: 400 });
    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashSafePin(newPin, salt);
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(secRef);
      if (!snap.exists || !snap.data()?.hasPin) return { ok: false as const, status: 404, error: 'PIN_NOT_CONFIGURED' };
      const data = snap.data() || {};
      const lockoutUntil = Number(data.lockoutUntil || 0);
      if (lockoutUntil > now) return { ok: false as const, status: 429, error: 'PIN_LOCKED', retryAfterSeconds: Math.ceil((lockoutUntil - now) / 1000) };
      if (!verifySafePinHash(currentPin, String(data.pinSalt || ''), String(data.pinHash || ''))) {
        const attempts = Number(data.failedAttempts || 0) + 1;
        const lockedUntil = attempts >= SAFE_PIN_MAX_ATTEMPTS ? now + SAFE_PIN_LOCKOUT_MS : 0;
        tx.set(secRef, { failedAttempts: attempts >= SAFE_PIN_MAX_ATTEMPTS ? 0 : attempts, lockoutUntil: lockedUntil, updatedAt: new Date().toISOString() }, { merge: true });
        return { ok: false as const, status: 401, error: 'INVALID_PIN', ...(lockedUntil ? { retryAfterSeconds: SAFE_PIN_LOCKOUT_MS / 1000 } : {}) };
      }
      tx.set(secRef, { pinAlgorithm: 'PBKDF2-SHA256', pinIterations: 210000, pinSalt: salt, pinHash, failedAttempts: 0, lockoutUntil: 0, pinChangedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, { merge: true });
      return { ok: true as const };
    });
    if (!result.ok) return NextResponse.json(result, { status: result.status });
    return NextResponse.json({ ok: true, pinStorage: 'salted-one-way-verifier' });
  }

  if (action === 'toggle_biometric') {
    const enabled = Boolean(body?.biometricEnabled);
    const biometricType = String(body?.biometricType || (enabled ? 'face_or_fingerprint' : 'none'));
    await secRef.set({ uid, biometricEnabled: enabled, biometricType, updatedAt: new Date().toISOString() }, { merge: true });
    await db.doc(`users/${uid}`).set({ biometricEnabled: enabled, biometricType, updatedAt: new Date().toISOString() }, { merge: true });
    return NextResponse.json({ ok: true, biometricEnabled: enabled });
  }

  if (action === 'verify') {
    const pin = String(body?.pin || '').trim();
    if (!/^\d{4,6}$/.test(pin)) return NextResponse.json({ error: 'INVALID_PIN_FORMAT' }, { status: 400 });

    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(secRef);
      if (!snap.exists) return { ok: false as const, status: 404, error: 'PIN_NOT_CONFIGURED' };
      const data = snap.data() || {};
      const lockoutUntil = Number(data.lockoutUntil || 0);
      if (lockoutUntil > now) return { ok: false as const, status: 429, error: 'PIN_LOCKED', retryAfterSeconds: Math.ceil((lockoutUntil - now) / 1000) };

      const valid = verifySafePinHash(pin, String(data.pinSalt || ''), String(data.pinHash || ''));
      if (!valid) {
        const attempts = Number(data.failedAttempts || 0) + 1;
        const lockedUntil = attempts >= SAFE_PIN_MAX_ATTEMPTS ? now + SAFE_PIN_LOCKOUT_MS : 0;
        tx.set(secRef, { failedAttempts: attempts >= SAFE_PIN_MAX_ATTEMPTS ? 0 : attempts, lockoutUntil: lockedUntil, updatedAt: new Date().toISOString() }, { merge: true });
        return { ok: false as const, status: 401, error: 'INVALID_PIN', ...(lockedUntil ? { retryAfterSeconds: SAFE_PIN_LOCKOUT_MS / 1000 } : {}) };
      }
      tx.set(secRef, { failedAttempts: 0, lockoutUntil: 0, lastVerifiedAt: new Date().toISOString() }, { merge: true });
      return { ok: true as const };
    });

    if (!result.ok) return NextResponse.json(result, { status: result.status });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'INVALID_ACTION' }, { status: 400 });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
