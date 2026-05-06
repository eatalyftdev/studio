/**
 * PATCH /api/whatsapp/conversations/:wa_id/status
 * Updates the status of a conversation (open | pending | resolved).
 *
 * Body: { status: 'open' | 'pending' | 'resolved' }
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { updateConversationStatus, type ConversationStatus } from '@/lib/whatsapp-crm';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  status: z.enum(['open', 'pending', 'resolved']),
});

export const PATCH = withAdminAuth(async (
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

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  try {
    await updateConversationStatus(wa_id, parsed.data.status as ConversationStatus);
    return NextResponse.json({ success: true, wa_id, status: parsed.data.status });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}, 'settings');
