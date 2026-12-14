import { NextRequest, NextResponse } from 'next/server';
import { saveIncomingMessage, updateMessageStatus } from '@/lib/whatsapp-crm';
import { optOut, isOptOutMessage } from '@/lib/whatsapp/contacts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.SMSPRO_WEBHOOK_SECRET;
  if (secret) {
    const provided =
      req.headers.get('x-smspro-secret') ||
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (provided !== secret) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }
  }

  const payload = await req.json().catch(() => ({}));

  // DLR (delivery report) update
  if (payload?.dlr_status || payload?.status) {
    const msgId = String(payload?.message_id || payload?.id || '');
    const st = String(payload?.dlr_status || payload?.status || '').toLowerCase();
    if (msgId && (st === 'delivered' || st === 'failed' || st === 'sent')) {
      await updateMessageStatus({ wam_id: msgId, status: st }).catch(() => {});
    }
  }

  // Inbound SMS reply
  const from = String(payload?.from || payload?.msisdn || payload?.sender || '').replace(/\D/g, '');
  const text = String(payload?.text || payload?.message || payload?.content || '').trim();
  const msgId = String(payload?.message_id || payload?.id || `sms_in_${Date.now()}`);

  if (from && text) {
    if (isOptOutMessage(text)) {
      await optOut(from).catch(() => {});
    } else {
      await saveIncomingMessage({
        wa_id: from,
        wam_id: msgId,
        type: 'text',
        text: `[SMS Reply] ${text}`,
        contact_name: `SMS (${from})`,
        timestamp: new Date().toISOString(),
      }).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true });
}