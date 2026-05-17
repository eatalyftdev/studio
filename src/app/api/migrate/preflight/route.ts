import { NextRequest, NextResponse } from 'next/server';
import {
  handleCors,
  requireAdmin,
  corsHeaders,
  serverRateLimit,
  getClientIp,
} from '@/lib/api-auth';
import { getAdminAuth, getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import { getDbPool, getSupabaseAdmin } from '@/lib/supabase-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REQUIRED_TABLES = [
  'profiles',
  'wallets',
  'wallet_transactions',
  'app_settings',
  'maid_profiles',
  'bookings',
];

export async function OPTIONS(request: NextRequest) {
  return handleCors(request) ?? new NextResponse(null, { status: 204 });
}

function missingEnvVars(): string[] {
  const m: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) m.push('NEXT_PUBLIC_SUPABASE_URL');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) m.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!process.env.DATABASE_URL?.trim() && !process.env.SUPABASE_DB_URL?.trim()) m.push('DATABASE_URL');
  if (!isAdminConfigured()) m.push('Firebase Admin credential env incomplete');
  return m;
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

  const checks: Array<{ id: string; ok: boolean; label: string; detail?: string }> = [];
  const envMiss = missingEnvVars();
  checks.push({
    id: 'env',
    ok: envMiss.length === 0,
    label: 'Required environment variables present',
    detail: envMiss.length === 0 ? 'OK' : `Missing ${envMiss.join(', ')}`,
  });

  let firebaseAuthOk = false;
  let firebaseAuthDetail = '';
  try {
    const fbAuth = getAdminAuth();
    if (!fbAuth) throw new Error('Firebase Admin Auth unavailable');
    const lr = await fbAuth.listUsers(1);
    firebaseAuthOk = lr.users.length >= 1;
    firebaseAuthDetail =
      firebaseAuthOk ? `sample user count probe: ${lr.users.length}` : 'Firebase project has zero users';
  } catch (e: unknown) {
    firebaseAuthDetail = e instanceof Error ? e.message : String(e);
  }
  checks.push({
    id: 'firebase_auth',
    ok: firebaseAuthOk,
    label: 'Firebase Admin listUsers(1)',
    detail: firebaseAuthDetail,
  });

  let firestoreOk = false;
  let firestoreDetail = '';
  try {
    const db = getAdminFirestore();
    if (!db) throw new Error('Firestore admin unavailable');
    await db.collection('users').limit(1).get();
    firestoreOk = true;
    firestoreDetail = 'Read /users/* ok';
  } catch (e: unknown) {
    firestoreDetail = e instanceof Error ? e.message : String(e);
  }
  checks.push({
    id: 'firestore_read',
    ok: firestoreOk,
    label: 'Firestore reachable',
    detail: firestoreDetail,
  });

  let profilesProbeOk = false;
  let profilesProbeDetail = '';
  try {
    const sb = getSupabaseAdmin();
    if (!sb) throw new Error('Supabase admin client unavailable');
    const probe = await sb.from('profiles').select('id').limit(1);
    if (probe.error) throw probe.error;
    profilesProbeOk = true;
    profilesProbeDetail = `rows returned ${probe.data?.length ?? 0}`;
  } catch (e: unknown) {
    profilesProbeDetail = e instanceof Error ? e.message : String(e);
  }
  checks.push({
    id: 'supabase_service_profiles',
    ok: profilesProbeOk,
    label: 'Supabase service-role profiles probe',
    detail: profilesProbeDetail,
  });

  let tablesOk = false;
  let tablesDetail = '';
  const pool = getDbPool();
  if (!pool) {
    tablesDetail = 'PostgreSQL DATABASE_URL missing';
  } else {
    try {
      const r = await pool.query<{ tbl: number }>(
        `SELECT COUNT(*)::int AS tbl FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
        [REQUIRED_TABLES]
      );
      const tbl = Number(r.rows[0]?.tbl ?? 0);
      tablesOk = tbl >= REQUIRED_TABLES.length;
      tablesDetail = `${tbl}/${REQUIRED_TABLES.length} required tables (${REQUIRED_TABLES.join(', ')})`;
    } catch (e: unknown) {
      tablesDetail = e instanceof Error ? e.message : String(e);
    }
  }
  checks.push({
    id: 'postgres_tables',
    ok: tablesOk,
    label: 'Supabase Postgres schema tables',
    detail: tablesDetail,
  });

  const ready = checks.every((c) => c.ok);

  return NextResponse.json({ ready, checks }, { headers: cors });
}

