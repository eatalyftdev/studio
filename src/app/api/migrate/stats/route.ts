import { NextRequest, NextResponse } from 'next/server';
import {
  handleCors,
  requireAdmin,
  corsHeaders,
  serverRateLimit,
  getClientIp,
} from '@/lib/api-auth';
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase-admin';
import { getMigrationQuickStats } from '@/lib/migration/firebase-export';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  return handleCors(request) ?? new NextResponse(null, { status: 204 });
}

export async function GET(request: NextRequest) {
  const pre = handleCors(request);
  if (pre) return pre;

  const origin = request.headers.get('origin');
  const cors = corsHeaders(origin);
  const rl = serverRateLimit(getClientIp(request), request.nextUrl.pathname, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: cors });
  }

  const authResult = await requireAdmin(request);
  if ('error' in authResult) {
    const res = authResult.error;
    const headers = new Headers(res.headers);
    Object.entries(cors).forEach(([key, val]) => headers.set(key, val));
    return new NextResponse(res.body, { status: res.status, headers });
  }

  const fbAuth = getAdminAuth();
  const fbDb = getAdminFirestore();
  if (!fbAuth || !fbDb) {
    return NextResponse.json({ error: 'Firebase not configured' }, { status: 503, headers: cors });
  }

  const stats = await getMigrationQuickStats(fbAuth, fbDb);

  return NextResponse.json(
    {
      firebaseUsers: stats.firebaseUsers,
      firestoreDocs: stats.firestoreDocsApprox,
      storageFiles: stats.storageFiles,
      settingsDocs: stats.settingsDocsApprox,
    },
    { headers: cors }
  );
}
