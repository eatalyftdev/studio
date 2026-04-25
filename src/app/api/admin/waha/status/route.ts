/**
 * @fileOverview GET /api/admin/waha/status
 * Proxies to the WAHA gateway GET /status and merges Firestore system/waha_status doc.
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

export const GET = withAdminAuth(async (_req: NextRequest): Promise<NextResponse> => {
  /* ── 1. Proxy to WAHA gateway ───────────────────────────────────────────── */
  let gatewayData: Record<string, unknown> = {};
  let gatewayError: string | null = null;

  try {
    const rawBody = JSON.stringify({});
    const res = await fetch(`${GATEWAY_URL}/status`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'x-waha-signature': sign(rawBody) },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      gatewayData = await res.json();
    } else {
      gatewayError = `Gateway HTTP ${res.status}`;
    }
  } catch (err: unknown) {
    gatewayError = err instanceof Error ? err.message : 'Gateway unreachable';
  }

  /* ── 2. Merge Firestore system/waha_status ──────────────────────────────── */
  let firestoreStatus: Record<string, unknown> = {};
  try {
    const db = getDb();
    if (db) {
      const snap = await db.collection('system').doc('waha_status').get();
      if (snap.exists) firestoreStatus = snap.data() ?? {};
    }
  } catch { /* non-fatal */ }

  return NextResponse.json({
    gateway: gatewayError ? { error: gatewayError } : gatewayData,
    firestore: firestoreStatus,
    ok: !gatewayError,
  });
}, 'settings');
