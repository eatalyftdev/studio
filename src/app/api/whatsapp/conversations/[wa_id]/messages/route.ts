/**
 * GET  /api/whatsapp/conversations/:wa_id/messages — fetch thread
 * POST /api/whatsapp/conversations/:wa_id/messages — send & persist outgoing
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getThread, saveOutgoingMessage } from '@/lib/whatsapp-crm';
import { wahaClient } from '@/lib/waha';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GetQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const PostBodySchema = z.object({
  text: z.string().min(1).max(4096),
});

export const GET = withAdminAuth(async (
  req: NextRequest,
  _auth,
  { params }: { params: { wa_id: string } },
): Promise<NextResponse> => {
  const wa_id = params.wa_id;
  if (!wa_id) return NextResponse.json({ success: false, error: 'wa_id required' }, { status: 400 });

  const qs = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = GetQuerySchema.safeParse(qs);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  try {
    const result = await getThread(wa_id, parsed.data.limit);
    return NextResponse.json({ success: true, wa_id, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}, 'settings');

export const POST = withAdminAuth(async (
  req: NextRequest,
  _auth,
  { params }: { params: { wa_id: string } },
): Promise<NextResponse> => {
  const wa_id = params.wa_id;
  if (!wa_id) return NextResponse.json({ success: false, error: 'wa_id required' }, { status: 400 });

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = PostBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const { text } = parsed.data;

  /* ── 1. Send via WAHA ────────────────────────────────────────────────────── */
  let wam_id: string | null = null;
  let provider: string = 'waha';
  let sendError: string | null = null;

  try {
    const result = await wahaClient(wa_id, text);
    if (result.success) {
      wam_id = result.messageId ?? null;
    } else {
      sendError = result.error ?? 'WAHA send failed';
      /* Fallback: Twilio */
      try {
        const { sendWhatsApp } = await import('@/api/whatsapp/twilio');
        const tr = await sendWhatsApp(wa_id, text);
        if (tr.success) {
          wam_id = tr.sid ?? null;
          provider = 'twilio';
          sendError = null;
        }
      } catch { /* fall through — persist anyway with failed status */ }
    }
  } catch (err) {
    sendError = err instanceof Error ? err.message : 'Send error';
  }

  /* ── 2. Persist to Firestore ─────────────────────────────────────────────── */
  const msg = await saveOutgoingMessage({
    wa_id,
    wam_id,
    type: 'text',
    text,
    status: sendError ? 'failed' : 'sent',
  });

  if (sendError) {
    return NextResponse.json({ success: false, error: sendError, message: msg }, { status: 502 });
  }

  return NextResponse.json({ success: true, provider, wam_id, message: msg });
}, 'settings');
