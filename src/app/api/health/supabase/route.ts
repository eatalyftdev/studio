import { NextResponse } from 'next/server';
import { checkSupabaseTarget, targetCode, type SupabaseTargetCheck } from '@/lib/supabase-target';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/health/supabase — does the configured URL host match the anon
 * key's `ref` claim, and does the host resolve?
 *
 * Public by design, same posture as /api/health/env: this returns a hostname,
 * two project refs and booleans. It never returns the URL, the key, or any
 * value that could be replayed.
 *
 * `ok: false` here is the signal that production is pointed at the wrong
 * project (or a deleted one) — the case that surfaced as a site-wide 503 on
 * app_settings/realtime/admins.
 */
async function build(): Promise<{ check: SupabaseTargetCheck; code: string }> {
  const check = await checkSupabaseTarget({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  return { check, code: targetCode(check) };
}

export async function GET() {
  const { check, code } = await build();
  return NextResponse.json(
    { service: 'eatalyft-supabase-target', ...check, code },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'X-Supabase-Target-OK': check.ok ? '1' : '0',
        'X-Supabase-Target-Code': encodeURIComponent(code),
      },
    },
  );
}

export async function HEAD() {
  const { check, code } = await build();
  return new Response(null, {
    status: 200,
    headers: {
      'X-Supabase-Target-OK': check.ok ? '1' : '0',
      'X-Supabase-Target-Code': encodeURIComponent(code),
    },
  });
}
