/**
 * GET /api/whatsapp/conversations
 *
 * Returns paginated conversation list from Firestore wa_conversations.
 *
 * Query params:
 *   page   — page number (default 1)
 *   limit  — page size 1–100 (default 30)
 *   status — 'open' | 'pending' | 'resolved' (optional filter)
 *
 * @security Firebase ID token required + admin role
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getConversations, type ConversationStatus } from '@/lib/whatsapp-crm';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  page:   z.coerce.number().int().min(1).default(1),
  limit:  z.coerce.number().int().min(1).max(100).default(30),
  status: z.enum(['open', 'pending', 'resolved']).optional(),
});

export const GET = withAdminAuth(async (req: NextRequest): Promise<NextResponse> => {
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = QuerySchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const { page, limit, status } = parsed.data;

  try {
    const result = await getConversations(page, limit, status as ConversationStatus | undefined);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}, 'settings');
