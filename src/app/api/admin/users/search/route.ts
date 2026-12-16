/**
 * GET /api/admin/users/search?q=term&role=driver&limit=12
 * Searches users in Firestore by name or email.
 * Admin-only endpoint — reads from session cookie.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function searchUsers(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();
  const role = searchParams.get('role') || '';
  const lim = Math.min(parseInt(searchParams.get('limit') || '12', 10), 50);

  if (q.length < 2) {
    return NextResponse.json({ users: [] });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });
  }

  try {
    // Firestore doesn't support OR queries or full-text search, so we query
    // by email prefix match then filter client-side by name as needed.
    let query = db.collection('users').orderBy('email', 'asc').limit(lim);
    const snap = await query.get();
    const users = snap.docs.map((d) => {
      const p = d.data() as Record<string, unknown>;
      return {
        uid: d.id,
        email: String(p.email || ''),
        name: p.full_name || ((p.email as string | undefined)?.split('@')[0]) || d.id.slice(0, 8),
        role: p.role || 'user',
        phone: p.phone || '',
        photoURL: p.avatar_url || null,
      };
    }).filter(u => String(u.email).toLowerCase().includes(q.toLowerCase()) || String(u.name).toLowerCase().includes(q.toLowerCase()));

    if (role) {
      users.filter(u => u.role === role);
    }

    return NextResponse.json({ users });
  } catch (err: any) {
    console.error('[users/search]', err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const GET = withAdminAuth(searchUsers);
