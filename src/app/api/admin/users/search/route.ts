/**
 * GET /api/admin/users/search?q=term&role=driver&limit=12
 * Searches profiles table in Supabase by name or email.
 * Admin-only endpoint — reads from session cookie.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { withAdminAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function searchUsers(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q     = (searchParams.get('q') || '').trim();
  const role  = searchParams.get('role') || '';
  const lim   = Math.min(parseInt(searchParams.get('limit') || '12', 10), 50);

  if (q.length < 2) {
    return NextResponse.json({ users: [] });
  }

  const admin = getAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  try {
    let query = admin
      .from('profiles')
      .select('id, full_name, email, role, phone, avatar_url')
      .or(`email.ilike.%${q}%,full_name.ilike.%${q}%`)
      .order('full_name', { ascending: true })
      .limit(lim);

    if (role) {
      query = query.eq('role', role);
    }

    const { data, error } = await query;
    if (error) throw error;

    const users = (data || []).map(p => ({
      uid:      p.id,
      email:    p.email || '',
      name:     p.full_name || p.email?.split('@')[0] || p.id.slice(0, 8),
      role:     p.role || 'user',
      phone:    p.phone || '',
      photoURL: p.avatar_url || null,
    }));

    return NextResponse.json({ users });
  } catch (err: any) {
    console.error('[users/search]', err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const GET = withAdminAuth(searchUsers);
