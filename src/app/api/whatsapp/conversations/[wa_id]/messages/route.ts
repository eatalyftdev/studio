/**
 * GET  /api/whatsapp/conversations/:wa_id/messages — fetch thread
 * POST /api/whatsapp/conversations/:wa_id/messages — send & persist via Meta Cloud API
 *
 * WAHA gateway has been retired. All outbound messages now use sendText() from
 * src/lib/meta-whatsapp.ts (Meta Graph API).
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getThread, saveOutgoingMessage } from '@/lib/whatsapp-crm';
import { sendText } from '@/lib/meta-whatsapp';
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

  /* ── Send via Meta Cloud API ─────────────────────────────────────────────── */
  const metaResult = await sendText(wa_id, text);

  /* ── Persist to Firestore CRM ────────────────────────────────────────────── */
  const msg = await saveOutgoingMessage({
    wa_id,
    wam_id: metaResult.messageId ?? null,
    type:   'text',
    text,
    status: metaResult.success ? 'sent' : 'failed',
  });

  if (!metaResult.success) {
    return NextResponse.json(
      { success: false, error: metaResult.error ?? 'Meta API send failed', message: msg },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true, provider: 'meta', wam_id: metaResult.messageId, message: msg });
}, 'settings');
