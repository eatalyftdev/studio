import { NextRequest, NextResponse } from 'next/server';
import { updateDelivery } from '@/lib/otp/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// In-memory dedupe cache (per instance) for webhook event/message IDs.
const processedIds = new Map<string, number>();
const DEDUPE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function isDuplicate(msgId: string): boolean {
  const now = Date.now();
  // Sweep expired entries
  for (const [key, ts] of processedIds.entries()) {
    if (now - ts > DEDUPE_TTL_MS) processedIds.delete(key);
  }
  if (processedIds.has(msgId)) return true;
  processedIds.set(msgId, now);
  return false;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // No webhook secret for Reawap — accept all POSTs, return 200 immediately.
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  const p = payload as Record<string, unknown>;
  const eventId = String(p?.event_id || p?.eventId || p?.id || '');
  const messageId = String(p?.message_id || p?.messageId || p?.id || '');
  const dedupeKey = eventId || messageId;
  if (dedupeKey && isDuplicate(dedupeKey)) {
    return NextResponse.json({ ok: true });
  }

  const eventType = String(p?.event || p?.type || 'message');

  // Delivery / read status update
  if (eventType.includes('status') || p?.status) {
    const msgId = String(p?.message_id || p?.messageId || p?.id || '');
    const rawStatus = String(p?.status || '').toLowerCase();
    if (msgId && (rawStatus === 'sent' || rawStatus === 'delivered' || rawStatus === 'read' || rawStatus === 'failed')) {
      await updateDelivery(msgId, { delivery_status: rawStatus }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true });
}
