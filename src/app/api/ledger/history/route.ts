export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/ledger/history?limit=50&type=&format=json|csv — the caller's own
 * transaction history with filters + CSV export. Reads the user mirror
 * (users/{uid}/transactions), which the transfer/parcel/withdrawal flows
 * write on every move. Auth required; own rows only.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/ledger/history', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const p = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 50) || 50, 1), 200);
  const type = p.get('type');
  const format = p.get('format') === 'csv' ? 'csv' : 'json';

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  let q: FirebaseFirestore.Query = db
    .collection('users').doc(auth.decoded.uid).collection('transactions')
    .orderBy('createdAt', 'desc')
    .limit(limit);
  if (type) q = q.where('category', '==', type);

  const snap = await q.get();
  const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));

  if (format === 'csv') {
    const header = ['ref', 'type', 'category', 'amount', 'currency', 'status', 'description', 'createdAt'];
    const esc = (v: unknown): string => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [header.join(','), ...items.map((r) =>
      header.map((h) => esc(h === 'createdAt' ? JSON.stringify(r[h] ?? '') : r[h])).join(',')
    )].join('\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ledger-history.csv"',
      },
    });
  }
  return NextResponse.json({ items });
}
