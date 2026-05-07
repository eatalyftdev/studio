/**
 * @fileOverview GET /api/admin/waha/logs
 * Returns last 100 notification_logs from Firestore, with optional filters.
 *
 * Query params:
 *   channel  — 'whatsapp' | 'fcm' | 'email'
 *   status   — 'sent' | 'failed'
 *   event    — NotificationEvent value
 *   limit    — 1..100 (default 100)
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  channel: z.enum(['whatsapp', 'fcm', 'email']).optional(),
  status:  z.enum(['sent', 'failed']).optional(),
  event:   z.string().max(64).optional(),
  limit:   z.coerce.number().int().min(1).max(100).default(100),
});

export const GET = withAdminAuth(async (req: NextRequest): Promise<NextResponse> => {
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = QuerySchema.safeParse(params);

  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const { channel, status, event, limit } = parsed.data;

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB offline' }, { status: 503 });

    let query: FirebaseFirestore.Query = db
      .collection('notification_logs')
      .orderBy('createdAt', 'desc')
      .limit(limit);

    if (channel) query = query.where('channel', '==', channel);
    if (status)  query = query.where('status',  '==', status);
    if (event)   query = query.where('event',   '==', event);

    const snap = await query.get();

    const logs = snap.docs.map(d => {
      const data = d.data();
      return {
        id:        d.id,
        userId:    data.userId,
        event:     data.event,
        channel:   data.channel,
        status:    data.status,
        provider:  data.provider,
        messageId: data.messageId ?? null,
        error:     data.error ?? null,
        params:    data.params ?? {},
        createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null,
      };
    });

    return NextResponse.json({ success: true, logs, count: logs.length });
  } catch {
    return NextResponse.json({ success: false, error: 'Erreur interne' }, { status: 500 });
  }
}, 'settings');
