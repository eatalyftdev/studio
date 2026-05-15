import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/supabase-server';

export async function GET(_req: NextRequest) {
  try {
    const rows = await query<{ key: string; value: unknown }>(
      'SELECT key, value FROM public.app_settings ORDER BY key'
    );
    const flat: Record<string, unknown> = {};
    for (const row of rows) {
      flat[row.key] = row.value;
    }
    return NextResponse.json({ success: true, settings: flat });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { key, value, description } = body;
    if (!key) return NextResponse.json({ error: 'key is required' }, { status: 400 });
    await query(
      `INSERT INTO public.app_settings (key, value, description)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (key) DO UPDATE SET value = $2::jsonb, description = COALESCE($3, app_settings.description), updated_at = NOW()`,
      [key, JSON.stringify(value), description ?? null]
    );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
