/**
 * GET /api/v1/admin/health  —  Jarvis intent: ADMIN_HEALTH
 *
 * Phase 2: real wiring → calls public /api/health and reshapes for Jarvis.
 *
 * @security Bearer JARVIS_SERVICE_KEY  (admin role enforced)
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { internalBaseUrl } from '@/lib/internal-fetch';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  if (a.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'admin role required' }, { status: 403 });
  }

  try {
    const url = `${internalBaseUrl(req).replace(/\/+$/, '')}/api/health`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    const data = await res.json().catch(() => ({}));
    const status = data?.status || (res.ok ? 'healthy' : 'down');
    return NextResponse.json({
      success: true,
      intent: 'ADMIN_HEALTH',
      overall: status,
      services: {
        database: data?.checks?.database?.status || data?.db || 'unknown',
        redis: data?.checks?.redis?.status || 'unknown',
        fcm: data?.checks?.fcm?.status || 'unknown',
        websocket: data?.checks?.websocket?.status || 'unknown',
      },
      raw: data,
      checked_at: new Date().toISOString(),
    });
  } catch (err) {
    logger.warn('[v1/admin/health] health probe failed', {
      route: '/api/v1/admin/health',
      extra: { error: err instanceof Error ? err.message : String(err) },
    });
    return NextResponse.json({
      success: false,
      intent: 'ADMIN_HEALTH',
      overall: 'down',
      error: 'health_probe_failed',
    }, { status: 503 });
  }
}
