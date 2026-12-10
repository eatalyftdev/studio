import { NextRequest, NextResponse } from 'next/server';
import { saveIncomingMessage, updateMessageStatus } from '@/lib/whatsapp-crm';
import { optOut, isOptOutMessage, upsertContact } from '@/lib/whatsapp/contacts';
import { sendReawapMessage } from '@/lib/messaging/reawap';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.REAWAP_WEBHOOK_SECRET;
  if (secret) {
    const provided =
      req.headers.get('x-reawap-secret') ||
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (provided !== secret) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
  }

  const payload = await req.json().catch(() => ({}));
  const eventType = String(payload?.event || payload?.type || 'message');

  // Delivery / read status update
  if (eventType.includes('status') || payload?.status) {
    const msgId = String(payload?.message_id || payload?.messageId || payload?.id || '');
    const rawStatus = String(payload?.status || '').toLowerCase();
    if (msgId && (rawStatus === 'sent' || rawStatus === 'delivered' || rawStatus === 'read' || rawStatus === 'failed')) {
      await updateMessageStatus({ wam_id: msgId, status: rawStatus }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  // Inbound customer reply
  const from = String(payload?.from || payload?.phone || payload?.sender || '').replace(/\D/g, '');
  const text = String(payload?.text || payload?.message || payload?.body || '').trim();
  const senderName = String(payload?.pushName || payload?.sender_name || from);
  const msgId = String(payload?.message_id || payload?.id || `rw_in_${Date.now()}`);

  if (from && text) {
    await upsertContact({ phoneNumber: from, displayName: senderName }).catch(() => {});
    if (isOptOutMessage(text)) {
      await optOut(from).catch(() => {});
      await sendReawapMessage({
        to: from,
        text: 'You have been unsubscribed from EataLyft promotional alerts. Reply START to re-subscribe.',
      }).catch(() => {});
    } else {
      await saveIncomingMessage({
        wa_id: from,
        wam_id: msgId,
        type: 'text',
        text,
        contact_name: senderName,
        timestamp: new Date().toISOString(),
      }).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true });
}