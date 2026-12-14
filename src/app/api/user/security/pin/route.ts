import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { handleCors } from '@/lib/api-auth';
import { encryptSecret, decryptSecret } from '@/lib/security/oauth-vault';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function hashPin256(pin: string, saltHex: string): string {
  return crypto
    .pbkdf2Sync(pin, Buffer.from(saltHex, 'hex'), 120_000, 32, 'sha256')
    .toString('hex');
}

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
  if (!uid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'Firestore unavailable' }, { status: 503 });
  }

  const body = await req.json();
  const action = String(body?.action || 'set');
  const secRef = db.doc(`users/${uid}/security/credentials`);

  if (action === 'set') {
    const pin = String(body?.pin || '').trim();
    if (!/^\d{4,6}$/.test(pin)) {
      return NextResponse.json({ error: 'Safe PIN must be 4 to 6 digits.' }, { status: 400 });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashPin256(pin, salt);
    const encryptedPin = encryptSecret(pin);

    await secRef.set(
      {
        uid,
        encryptionAlgo: 'AES-256-GCM + PBKDF2-SHA256',
        pinSalt: salt,
        pinHash,
        encryptedPin,
        hasPin: true,
        biometricEnabled: Boolean(body?.biometricEnabled ?? false),
        biometricType: String(body?.biometricType || 'none'),
        failedAttempts: 0,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    await db.doc(`users/${uid}`).set(
      {
        hasSafePin: true,
        biometricEnabled: Boolean(body?.biometricEnabled ?? false),
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    return NextResponse.json({ ok: true, hasSafePin: true, encryption: 'AES-256-GCM' });
  }

  if (action === 'toggle_biometric') {
    const enabled = Boolean(body?.biometricEnabled);
    const biometricType = String(body?.biometricType || (enabled ? 'face_or_fingerprint' : 'none'));
    await secRef.set(
      {
        uid,
        biometricEnabled: enabled,
        biometricType,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
    await db.doc(`users/${uid}`).set(
      { biometricEnabled: enabled, biometricType, updatedAt: new Date().toISOString() },
      { merge: true },
    );
    return NextResponse.json({ ok: true, biometricEnabled: enabled });
  }

  if (action === 'verify') {
    const pin = String(body?.pin || '').trim();
    const snap = await secRef.get();
    if (!snap.exists || !snap.data()?.pinHash) {
      return NextResponse.json({ error: 'Safe PIN not configured.' }, { status: 404 });
    }
    const data = snap.data()!;
    const candidateHash = hashPin256(pin, String(data.pinSalt || ''));
    const decryptedCheck = decryptSecret(String(data.encryptedPin || ''));
    const valid =
      crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(String(data.pinHash), 'hex')) &&
      decryptedCheck === pin;

    if (!valid) {
      await secRef.set({ failedAttempts: Number(data.failedAttempts || 0) + 1 }, { merge: true });
      return NextResponse.json({ ok: false, error: 'Incorrect Safe PIN.' }, { status: 401 });
    }

    await secRef.set({ failedAttempts: 0, lastVerifiedAt: new Date().toISOString() }, { merge: true });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}