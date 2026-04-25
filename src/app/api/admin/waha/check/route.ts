/**
 * @fileOverview GET /api/admin/waha/check?phone=237XXXXXXXXX
 * Checks whether a phone number has WhatsApp and persists result to Firestore.
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { createHmac } from 'crypto';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GATEWAY_URL    = process.env.WAHA_GATEWAY_URL  || 'http://localhost:3005';
const GATEWAY_SECRET = process.env.WAHA_GATEWAY_SECRET || '';

const PhoneSchema = z
  .string()
  .regex(/^237[2-9]\d{8}$/, 'Format invalide. Utilisez 237XXXXXXXXX (MTN/Orange Cameroun)');

function sign(body: string): string {
  return createHmac('sha256', GATEWAY_SECRET).update(body).digest('hex');
}

export const GET = withAdminAuth(async (req: NextRequest, auth): Promise<NextResponse> => {
  const phone = req.nextUrl.searchParams.get('phone') ?? '';

  const parsed = PhoneSchema.safeParse(phone);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message ?? 'Numéro invalide' },
      { status: 400 }
    );
  }

  const rawBody = JSON.stringify({});

  try {
    const res = await fetch(`${GATEWAY_URL}/check/${encodeURIComponent(phone)}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'x-waha-signature': sign(rawBody) },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: 'Gateway error' }, { status: 502 });
    }

    const data = await res.json() as { hasWhatsApp?: boolean; cached?: boolean };
    const hasWhatsApp = data.hasWhatsApp ?? false;

    /* Persist to Firestore admin/wa_check_history */
    try {
      const db = getDb();
      if (db) {
        const { Timestamp } = await import('firebase-admin/firestore');
        const histRef = db.collection('admin').doc('wa_check_history').collection('entries').doc();
        await histRef.set({
          phone,
          hasWhatsApp,
          cached: data.cached ?? false,
          checkedBy: auth.uid,
          checkedAt: Timestamp.now(),
        });
      }
    } catch { /* non-fatal */ }

    return NextResponse.json({ success: true, phone, hasWhatsApp, cached: data.cached ?? false });
  } catch {
    return NextResponse.json({ success: false, error: 'Gateway unreachable' }, { status: 502 });
  }
}, 'settings');
