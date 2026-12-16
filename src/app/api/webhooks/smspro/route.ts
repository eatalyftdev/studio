import { NextRequest, NextResponse } from 'next/server';
import { updateDelivery } from '@/lib/otp/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// In-memory dedupe cache (per instance) for webhook message IDs.
const processedIds = new Map<string, number>();
const DEDUPE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function isDuplicate(msgId: string): boolean {
  const now = Date.now();
  for (const [key, ts] of processedIds.entries()) {
    if (now - ts > DEDUPE_TTL_MS) processedIds.delete(key);
  }
  if (processedIds.has(msgId)) return true;
  processedIds.set(msgId, now);
  return false;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // No webhook secret for SMSPro — accept all POSTs, return 200 immediately.
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  const p = payload as Record<string, unknown>;
  const messageId = String(p?.message_id || p?.messageId || p?.id || '');
  if (messageId && isDuplicate(messageId)) {
    return NextResponse.json({ ok: true });
  }

  // DLR (delivery report) update
  if (p?.dlr_status || p?.status) {
    const msgId = String(p?.message_id || p?.id || '');
    const st = String(p?.dlr_status || p?.status || '').toLowerCase();
    if (msgId && (st === 'delivered' || st === 'failed' || st === 'sent')) {
      await updateDelivery(msgId, { delivery_status: st }).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true });
}
