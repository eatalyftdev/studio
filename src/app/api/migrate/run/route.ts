import { NextRequest, NextResponse } from 'next/server';
import {
  handleCors,
  requireAdmin,
  corsHeaders,
  serverRateLimit,
  getClientIp,
} from '@/lib/api-auth';
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase-admin';
import { getDbPool, getSupabaseAdmin } from '@/lib/supabase-server';
import { runFirebaseSupabaseMigration } from '@/lib/migration/engine';
import type { MigrateSsePayload } from '@/lib/migration/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function OPTIONS(request: NextRequest) {
  return handleCors(request) ?? new NextResponse(null, { status: 204 });
}

export async function POST(request: NextRequest) {
  const pre = handleCors(request);
  if (pre) return pre;

  const origin = request.headers.get('origin');
  const cors = corsHeaders(origin);
  const rl = serverRateLimit(getClientIp(request), request.nextUrl.pathname, 5, 120_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: cors });
  }

  const authResult = await requireAdmin(request);
  if ('error' in authResult) {
    const res = authResult.error;
    const headers = new Headers(res.headers);
    Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
    return new NextResponse(res.body, { status: res.status, headers });
  }

  let dryRun = false;
  let sendResetEmails = false;
  try {
    const body = (await request.json()) as {
      dryRun?: boolean;
      sendResetEmails?: boolean;
    };
    dryRun = Boolean(body?.dryRun);
    sendResetEmails = Boolean(body?.sendResetEmails);
  } catch {
    // empty body defaults
  }

  const supabase = getSupabaseAdmin();
  const pool = getDbPool();
  const fbAuth = getAdminAuth();
  const fbDb = getAdminFirestore();
  if (!supabase || !pool || !fbAuth || !fbDb) {
    return NextResponse.json(
      { error: 'Server not configured for migration' },
      { status: 503, headers: cors }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (payload: MigrateSsePayload) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        await runFirebaseSupabaseMigration({
          dryRun,
          sendResetEmails,
          supabaseAdmin: supabase,
          pool,
          auth: fbAuth,
          db: fbDb,
          emit,
        });
      } catch (e: unknown) {
        emit({
          type: 'error',
          message: e instanceof Error ? e.message : String(e),
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...cors,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Connection: 'keep-alive',
    },
  });
}
