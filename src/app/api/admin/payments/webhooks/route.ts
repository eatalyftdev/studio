/**
 * GET /api/admin/payments/webhooks — Webhooks Log (Phase 3).
 *
 * Latest rows from Supabase `webhook_events` (service-role read). Empty
 * (not an error) when the table is absent or silent.
 *
 * Auth: `settings` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
  try {
    const { data, error } = await supabaseAdmin
      .from('webhook_events')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return NextResponse.json({ items: data ?? [] });
  } catch (err) {
    return NextResponse.json({ items: [], warning: (err as Error)?.message ?? 'unavailable' });
  }
}, 'settings');
