/**
 * @fileOverview POST /api/auth/otp
 *
 * Generates an OTP code, stores it in Firestore otp_verifications,
 * and sends it to the user via WhatsApp + FCM.
 *
 * Body: { phone: string }
 *
 * @security Firebase Bearer token required (or open for pre-auth flow).
 *           Rate limited to 5 requests/hour per IP.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MINUTES = 10;

const BodySchema = z.object({
  phone: z.string().regex(/^237[2-9]\d{8}$/, 'Format: 237XXXXXXXXX (MTN/Orange Cameroun)'),
});

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/auth/otp', 5, 60 * 60 * 1000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const userId = auth.decoded.uid;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'Corps JSON invalide' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Numéro invalide' }, { status: 400 });
  }

  const { phone } = parsed.data;
  const code = generateOtp();
  const expiresAt = Timestamp.fromMillis(Date.now() + MINUTES * 60 * 1000);

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

    const otpRef = db.collection('otp_verifications').doc();
    await otpRef.set({
      userId,
      phone,
      code,
      status: 'pending',
      expiresAt,
      createdAt: Timestamp.now(),
    });

    /* Send OTP via WhatsApp (non-blocking — never fails the HTTP response) */
    fetchUserForNotification(userId).then(u => {
      const target = u ?? { id: userId, phone };
      notifyUser(target, ['whatsapp', 'fcm'], NotificationEvent.OTP_CODE, {
        code,
        minutes: MINUTES,
      }).catch(() => {});
    }).catch(() => {});

    return NextResponse.json({ success: true, otpId: otpRef.id, expiresIn: MINUTES * 60 });
  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'Impossible d\'envoyer l\'OTP.' }, { status: 500 });
  }
}
