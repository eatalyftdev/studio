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
  /* Session config for long-lived persistence:
   * - sessionPersistence: save auth state to disk so QR scan survives restarts
   * - engine.implementation: NOWEB (most stable, no Chrome dependency)
   * - noweb.store.enabled: persist message store between restarts
   */
  const sessionConfig = {
    config: {
      sessionPersistence: true,
      debug: false,
      engine: {
        implementation: process.env.WAHA_ENGINE ?? 'NOWEB',
      },
      noweb: {
        store: { enabled: true, fullSync: false },
      },
      webhooks: process.env.WAHA_WEBHOOK_URL
        ? [{ url: process.env.WAHA_WEBHOOK_URL, events: ['message', 'session.status'] }]
        : [],
    },
  };
  const rawBody = JSON.stringify(sessionConfig);

  try {
    /* Try WAHA v2/v3 REST session restart first */
    const sessionName = process.env.WAHA_SESSION ?? 'default';
    let res = await fetch(`${GATEWAY_URL}/api/sessions/${sessionName}/restart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-waha-signature': sign(rawBody) },
      body: rawBody,
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);

    /* Fall back to legacy /restart-session endpoint */
    if (!res || !res.ok) {
      res = await fetch(`${GATEWAY_URL}/restart-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-waha-signature': sign(rawBody) },
        body: rawBody,
        signal: AbortSignal.timeout(10000),
      });
    }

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
