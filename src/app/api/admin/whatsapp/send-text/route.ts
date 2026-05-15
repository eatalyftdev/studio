/**
 * POST /api/admin/whatsapp/send-text
 *
 * Admin: send a free-text WhatsApp message within the 24-hour customer service window.
 * Checks that the contact sent a message in the last 24 hours before allowing send.
 *
 * Body: { to: string, body: string }
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { sendTextMessage } from '@/lib/whatsapp/sendMessage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAdminAuth(async (req: NextRequest): Promise<NextResponse> => {
  let body: { to?: string; body?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }

  const { to, body: text } = body;
  if (!to || !text?.trim()) {
    return NextResponse.json({ error: 'to and body are required' }, { status: 400 });
  }

  // Check 24-hour window
  const windowOk = await check24hWindow(to);
  if (!windowOk) {
    return NextResponse.json({
      error: '24h_window_expired',
      message: 'No inbound message from this contact in the last 24 hours. Use a template message instead.',
    }, { status: 422 });
  }

  const result = await sendTextMessage({
    to,
    body: text.slice(0, 4096),
    relatedService: 'admin',
    sentByAdmin: true,
  });

  return NextResponse.json({ ok: result.success, wamid: result.wamid, error: result.error });
}, 'settings');

async function check24hWindow(phone: string): Promise<boolean> {
  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return true; // allow in dev
    const db = getAdminFirestore();
    if (!db) return true;
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const snap = await db
      .collection('whatsapp_messages')
      .where('fromNumber', '==', phone)
      .where('direction', '==', 'inbound')
      .where('createdAt', '>=', cutoff)
      .limit(1)
      .get();
    if (!snap.empty) return true;

    // Also check wa_conversations subcollection (existing CRM)
    const convSnap = await db
      .collection('wa_conversations')
      .doc(phone)
      .collection('messages')
      .where('direction', '==', 'incoming')
      .where('createdAt', '>=', cutoff)
      .limit(1)
      .get();
    return !convSnap.empty;
  } catch {
    return true; // fail open
  }
}
