/**
 * GET /api/v1/admin/anomalies?severity=critical|warning|all
 *
 * Surfaces active incidents from `system/settings/incidents` so the admin
 * Jarvis can narrate "any anomalies?". Maps the existing `impact` field
 * onto the contract's `severity` taxonomy.
 *
 * @security Bearer JARVIS_SERVICE_KEY  (admin role enforced)
 */

import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { getDb } from '@/ai/firebase';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMPACT_TO_SEVERITY: Record<string, 'critical' | 'warning' | 'info'> = {
  critical: 'critical',
  major: 'critical',
  minor: 'warning',
  none: 'info',
};

export async function GET(req: NextRequest) {
  const ctx = guardJarvisRequest(req);
  if ('response' in ctx) return ctx.response;
  if (ctx.role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'admin role required' },
      { status: 403 },
    );
  }

  const severityFilter = (new URL(req.url).searchParams.get('severity') || 'all').toLowerCase();

  try {
    const db = getDb();
    const snap = await db
      .collection('system').doc('settings').collection('incidents')
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();

    const anomalies = snap.docs
      .map((d) => {
        const x = d.data() as Record<string, any>;
        const sev = IMPACT_TO_SEVERITY[(x.impact || 'minor') as string] || 'warning';
        return {
          id: d.id,
          title: x.title ?? '(untitled)',
          description: x.description ?? '',
          status: x.status ?? 'investigating',
          severity: sev,
          affectedServices: Array.isArray(x.affectedServices) ? x.affectedServices : [],
          createdAt: x.createdAt ?? null,
          updatedAt: x.updatedAt ?? null,
          resolved: x.status === 'resolved',
        };
      })
      .filter((a) => !a.resolved)
      .filter((a) => severityFilter === 'all' || a.severity === severityFilter);

    return NextResponse.json({
      success: true,
      count: anomalies.length,
      severity: severityFilter,
      anomalies,
    });
  } catch (err) {
    logger.error('[v1/admin/anomalies] read failed', { extra: { error: err instanceof Error ? err.message : String(err) } });
    return NextResponse.json(
      { success: false, error: 'anomaly read failed' },
      { status: 500 },
    );
  }
}
