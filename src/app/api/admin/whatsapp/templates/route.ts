/**
 * GET /api/admin/whatsapp/templates
 *
 * Returns all WhatsApp templates from Firestore `whatsapp_templates`.
 * Falls back to the static TEMPLATE_DEFINITIONS if Firestore has none yet.
 *
 * Query params:
 *   serviceType — optional filter (food_order | ride | bus | ...)
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getActiveTemplates } from '@/lib/whatsapp/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (req: NextRequest): Promise<NextResponse> => {
  const serviceType = req.nextUrl.searchParams.get('serviceType') ?? undefined;
  try {
    const templates = await getActiveTemplates(serviceType);
    return NextResponse.json({ templates, total: templates.length });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ templates: [], error: msg }, { status: 500 });
  }
}, 'settings');
