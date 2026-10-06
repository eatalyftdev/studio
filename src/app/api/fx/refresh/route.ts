/**
 * /api/fx/refresh — Rate-engine trigger + status.
 *
 *   POST  — run a refresh cycle. Manual body: { force?: boolean, providerId?: string }
 *   GET   — engine status (last refresh, config, registered providers).
 *
 * Auth (either):
 *   1. Server-to-server — `Authorization: Bearer <ADMIN_SECRET|CRON_SECRET>`
 *      (Vercel Cron sends CRON_SECRET; see vercel.json `crons`). Actor: 'cron'.
 *   2. Admin session — Firebase credentials + `rates:override` permission (or `*`).
 *
 * Schedule: daily at 00:00 UTC via vercel.json. This was previously a
 * 15-minute schedule, which Vercel Hobby rejects at deploy time (sub-daily
 * crons are a paid-plan feature), so the interval is now one day. If rates
 * must stay fresher than daily, add an in-app/on-demand trigger rather than
 * a sub-daily schedule. Overlapping ticks collapse via the engine's
 * single-flight lock.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getClientIp,
  handleCors,
  rateLimitResponse,
  resolveAdminContext,
  serverRateLimit,
  verifyToken,
} from '@/lib/api-auth';
import { refreshRates } from '@/lib/fx/engine';
import { listFxProviders } from '@/lib/fx/providers/registry';
import { loadFxConfig, loadLastRefresh } from '@/lib/fx/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const RefreshBody = z.object({
  force: z.boolean().optional(),
  providerId: z.string().min(1).max(64).optional(),
});

interface Caller { actor: string }

async function authenticate(request: NextRequest): Promise<Caller | NextResponse> {
  // 1. Server-to-server (cron / internal).
  const serverSecrets = [process.env.ADMIN_SECRET, process.env.CRON_SECRET].filter(Boolean) as string[];
  const header = request.headers.get('Authorization') || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (bearer && serverSecrets.includes(bearer)) return { actor: 'cron' };

  // 2. Admin session with the rates:override grant.
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const ctx = await resolveAdminContext(tokenResult.decoded.uid, tokenResult.decoded);
  if (!ctx) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Not an admin account.' }, { status: 403 });
  }
  const allowed =
    ctx.isSuperAdmin || ctx.permissions.includes('*') || ctx.permissions.includes('rates:override');
  if (!allowed) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Missing permission: rates:override' }, { status: 403 });
  }
  return { actor: `admin:${ctx.uid}` };
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/fx/refresh', 12, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const caller = await authenticate(request);
  if (caller instanceof NextResponse) return caller;

  let body: z.infer<typeof RefreshBody> = {};
  try {
    const raw = await request.json();
    if (raw && typeof raw === 'object') body = RefreshBody.parse(raw);
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { force?, providerId? }.' }, { status: 400 });
  }

  try {
    const summary = await refreshRates({ force: body.force, providerId: body.providerId, actor: caller.actor });
    return NextResponse.json({ success: true, ...summary });
  } catch (err) {
    return NextResponse.json(
      { error: 'REFRESH_FAILED', message: (err as Error)?.message ?? 'Refresh cycle failed.' },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const caller = await authenticate(request);
  if (caller instanceof NextResponse) return caller;

  const [config, last] = await Promise.all([loadFxConfig(), loadLastRefresh()]);
  return NextResponse.json({
    config,
    lastRefresh: last,
    providers: listFxProviders().map((p) => ({ id: p.id, label: p.label, ready: safeReady(p) })),
  });
}

function safeReady(p: { ready: () => boolean }): boolean {
  try {
    return p.ready();
  } catch {
    return false;
  }
}
