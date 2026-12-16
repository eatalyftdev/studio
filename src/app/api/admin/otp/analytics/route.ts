/**
 * GET /api/admin/otp/analytics — send/verify success, cost, failures (Phase 6).
 * Bounded scans (≤2000 rows). Cost = sends × configured unit cost.
 * Auth: `otp:view`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { loadOtpKnobs } from '@/lib/otp/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const days = Math.min(Math.max(Number(request.nextUrl.searchParams.get('days') ?? 7), 1), 90);
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const knobs = await loadOtpKnobs();
  const db = getAdminFirestore();
  let rows: Array<{ status: string; channel: string; country_code: string | null; delivery_status: string | null }> = [];
  if (db) {
    const snap = await db.collection('otp_requests')
      .where('created_at', '>=', since)
      .limit(2000)
      .get();
    rows = snap.docs.map((d) => d.data() as { status: string; channel: string; country_code: string | null; delivery_status: string | null });
  }

  const by = (key: (r: (typeof rows)[number]) => string) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
    return [...m.entries()].map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count);
  };
  const sends = rows.length;
  const verified = rows.filter((r) => r.status === 'verified').length;
  const failed = rows.filter((r) => r.status === 'failed').length;
  const expired = rows.filter((r) => r.status === 'expired').length;
  const delivered = rows.filter((r) => ['delivered', 'read'].includes(r.delivery_status ?? '')).length;
  const estCost = Math.round(sends * knobs.costPerSend * 100) / 100;

  return NextResponse.json({
    windowDays: days,
    scanned: rows.length,
    truncated: rows.length >= 2000,
    sends,
    verified,
    verifyRate: sends > 0 ? Math.round((verified / sends) * 1000) / 10 : 0,
    failed,
    expired,
    delivered,
    deliveryRate: sends > 0 ? Math.round((delivered / sends) * 1000) / 10 : 0,
    estCostUsd: estCost,
    spendCap: knobs.dailySpendCap,
    byStatus: by((r) => r.status),
    byChannel: by((r) => r.channel),
    byCountry: by((r) => r.country_code ?? '??'),
    byDelivery: by((r) => r.delivery_status ?? 'unknown'),
  });
}, 'otp:view');
