/**
 * POST /api/whatsapp/conversations/:wa_id/read
 * Resets the unread_count for the given conversation to 0.
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { markConversationRead } from '@/lib/whatsapp-crm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAdminAuth(async (
  _req: NextRequest,
  _auth,
  { params }: { params: { wa_id: string } },
): Promise<NextResponse> => {
  const wa_id = params.wa_id;
  if (!wa_id) return NextResponse.json({ success: false, error: 'wa_id required' }, { status: 400 });

  try {
    await markConversationRead(wa_id);
    return NextResponse.json({ success: true, wa_id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}, 'settings');
