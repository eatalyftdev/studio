/**
 * GET /api/admin/notify/tokens (notifications:view).
 * Device-token COUNTS only — grouped by platform/kind/app. Raw tokens never
 * leave the server (rules deny all client reads; this endpoint aggregates).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { handleCors, withAdminAuth, type AuthContext } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const active = await db.collection(NOTIFY_COLLECTIONS.TOKENS).where('revoked', '==', false).limit(2000).get().catch(() => null);
  const byPlatform: Record<string, number> = {};
  const byKind: Record<string, number> = {};
  const byApp: Record<string, number> = {};
  let total = 0;
  active?.docs.forEach((d) => {
    const v = d.data() as { platform?: string; kind?: string; app?: string };
    total += 1;
    byPlatform[String(v.platform ?? '?')] = (byPlatform[String(v.platform ?? '?')] ?? 0) + 1;
    byKind[String(v.kind ?? '?')] = (byKind[String(v.kind ?? '?')] ?? 0) + 1;
    byApp[String(v.app ?? '?')] = (byApp[String(v.app ?? '?')] ?? 0) + 1;
  });
  return NextResponse.json({ total, byPlatform, byKind, byApp, scannedCap: 2000 });
}, 'notifications:view');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'GET, OPTIONS' } });
}
