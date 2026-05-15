/**
 * GET /api/elyft/history?threadId=&limit=50&panelRole=
 *
 * Returns message history for a thread. Admins can query any user's thread
 * by passing ?userId=. Non-admin callers can only see their own messages.
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request: NextRequest, decoded) => {
  if (!isAdminConfigured()) {
    return NextResponse.json({ ok: true, messages: [], threads: [] });
  }

  const { searchParams } = request.nextUrl;
  const threadId = searchParams.get('threadId');
  const panelRole = searchParams.get('panelRole');
  const targetUserId = searchParams.get('userId') ?? decoded.uid;
  const maxLimit = Math.min(parseInt(searchParams.get('limit') ?? '50', 10), 200);

  // Only admins can query other users' history
  const isAdmin = decoded.role === 'admin' || decoded.role === 'superAdmin' || decoded.role === 'super_admin';
  const effectiveUserId = isAdmin ? targetUserId : decoded.uid;

  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'Firestore not initialized' }, { status: 503 });

    if (threadId) {
      // Single thread message history
      let q = db.collection('elyft_messages')
        .where('threadId', '==', threadId)
        .where('isDeleted', '!=', true)
        .orderBy('isDeleted')
        .orderBy('createdAt', 'asc')
        .limit(maxLimit);

      if (!isAdmin) {
        q = db.collection('elyft_messages')
          .where('threadId', '==', threadId)
          .where('userId', '==', effectiveUserId)
          .orderBy('createdAt', 'asc')
          .limit(maxLimit);
      }

      const snap = await q.get();
      const messages = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      return NextResponse.json({ ok: true, messages });
    }

    // Thread list for user (or all users if admin)
    let tq = db.collection('elyft_threads')
      .where('userId', '==', effectiveUserId)
      .orderBy('updatedAt', 'desc')
      .limit(maxLimit);

    if (isAdmin && panelRole) {
      tq = db.collection('elyft_threads')
        .where('panelRole', '==', panelRole)
        .orderBy('updatedAt', 'desc')
        .limit(maxLimit);
    } else if (isAdmin && !panelRole && targetUserId !== decoded.uid) {
      tq = db.collection('elyft_threads')
        .where('userId', '==', effectiveUserId)
        .orderBy('updatedAt', 'desc')
        .limit(maxLimit);
    }

    const snap = await tq.get();
    const threads = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ ok: true, threads });
  } catch (e) {
    console.error('[ElyftAI] History query failed:', e);
    return NextResponse.json({ error: 'query_failed', detail: String(e) }, { status: 500 });
  }
});
