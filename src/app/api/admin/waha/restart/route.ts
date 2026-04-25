/**
 * @fileOverview POST /api/admin/waha/restart
 * Proxies to WAHA gateway POST /restart-session and updates Firestore status doc.
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { createHmac } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GATEWAY_URL    = process.env.WAHA_GATEWAY_URL  || 'http://localhost:3005';
const GATEWAY_SECRET = process.env.WAHA_GATEWAY_SECRET || '';

function sign(body: string): string {
  return createHmac('sha256', GATEWAY_SECRET).update(body).digest('hex');
}

export const POST = withAdminAuth(async (_req: NextRequest): Promise<NextResponse> => {
  const rawBody = JSON.stringify({});

  try {
    const res = await fetch(`${GATEWAY_URL}/restart-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-waha-signature': sign(rawBody) },
      body: rawBody,
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: 'Gateway refused restart' }, { status: 502 });
    }

    /* Update Firestore status doc */
    try {
      const db = getDb();
      if (db) {
        const { FieldValue } = await import('firebase-admin/firestore');
        await db.collection('system').doc('waha_status').set(
          { status: 'RESTARTING', updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
      }
    } catch { /* non-fatal */ }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, error: 'Gateway unreachable' }, { status: 502 });
  }
}, 'settings');
