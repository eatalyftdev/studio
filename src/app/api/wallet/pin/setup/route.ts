export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { hashPin, isValidPinShape, verifyPin } from '@/lib/wallet/pin';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

/**
 * POST /api/wallet/pin/setup — set or rotate the transaction PIN.
 * Body: { pin } for first-time set; { pin, currentPin } to rotate.
 * PIN is bcrypt-hashed (cost 12); plaintext never stored. 5/min/IP.
 */
const BodySchema = z.object({
  pin: z.string().trim().min(4).max(6),
  currentPin: z.string().trim().min(4).max(6).optional(),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/wallet/pin/setup', 5, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success || !isValidPinShape(parsed.data.pin)) {
    return NextResponse.json({ error: 'INVALID_PIN', message: 'PIN must be 4–6 digits.' }, { status: 400 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const userRef = db.collection('users').doc(auth.decoded.uid);
  const snap = await userRef.get();
  const existing = snap.exists ? ((snap.data() as Record<string, unknown>).txnPinHash as string | undefined) : undefined;

  if (existing) {
    if (!parsed.data.currentPin || !(await verifyPin(parsed.data.currentPin, existing))) {
      return NextResponse.json({ error: 'WRONG_PIN', message: 'Current PIN is incorrect.' }, { status: 401 });
    }
  }
  await userRef.set(
    { txnPinHash: await hashPin(parsed.data.pin), txnPinUpdatedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
  logger.info('txn pin set', { userId: auth.decoded.uid });
  return NextResponse.json({ success: true });
}
