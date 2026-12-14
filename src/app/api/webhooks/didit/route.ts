import { NextRequest, NextResponse } from 'next/server';
import { verifyDiditWebhookSignature, applyDiditStatus } from '@/lib/kyc/didit';

export async function POST(req: NextRequest) {
  const signature = req.headers.get('x-didit-signature') ?? '';
  const payload = await req.text();
  const secret = process.env.DIDIT_WEBHOOK_SECRET;
  if (!secret || !verifyDiditWebhookSignature(payload, signature, secret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const event = body as { type?: string; data?: { uid?: string; sessionId?: string; status?: unknown } };
  const { uid, sessionId, status } = event?.data ?? {};
  if (uid && sessionId && typeof status === 'string' && (status === 'Approved' || status === 'Declined' || status === 'In Review')) {
    await applyDiditStatus(uid, sessionId, status).catch(() => {});
  }

  return NextResponse.json({ received: true });
}
