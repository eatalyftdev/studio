/**
 * @fileOverview POST /api/admin/waha/resend
 * Re-triggers a failed notification for a specific log entry.
 *
 * Body: { logId: string }
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { notifyUser, NotificationEvent, type NotificationChannel } from '@/lib/notifications';
import { fetchUserForNotification } from '@/lib/notifications';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  logId: z.string().min(1, 'logId is required'),
});

export const POST = withAdminAuth(async (req: NextRequest): Promise<NextResponse> => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Corps JSON invalide' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const { logId } = parsed.data;

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB offline' }, { status: 503 });

    /* ── 1. Read the original log entry ──────────────────────────────────── */
    const logSnap = await db.collection('notification_logs').doc(logId).get();
    if (!logSnap.exists) {
      return NextResponse.json({ success: false, error: 'Log introuvable' }, { status: 404 });
    }

    const log = logSnap.data()!;
    const { userId, event, channel, params } = log as {
      userId: string;
      event: string;
      channel: string;
      params: Record<string, string | number>;
    };

    if (!NotificationEvent[event as keyof typeof NotificationEvent]) {
      return NextResponse.json({ success: false, error: `Événement inconnu: ${event}` }, { status: 400 });
    }

    /* ── 2. Fetch user ───────────────────────────────────────────────────── */
    const user = await fetchUserForNotification(userId);
    if (!user) {
      return NextResponse.json({ success: false, error: 'Utilisateur introuvable' }, { status: 404 });
    }

    /* ── 3. Re-dispatch on the original channel ──────────────────────────── */
    await notifyUser(
      user,
      [channel as NotificationChannel],
      event as NotificationEvent,
      params ?? {}
    );

    return NextResponse.json({ success: true, logId, userId, event, channel });
  } catch {
    return NextResponse.json({ success: false, error: 'Erreur interne' }, { status: 500 });
  }
}, 'settings');
