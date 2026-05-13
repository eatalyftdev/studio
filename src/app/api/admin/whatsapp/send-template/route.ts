/**
 * POST /api/admin/whatsapp/send-template
 *
 * Admin: build and send a WhatsApp template message.
 * Auto-maps a flat variables object → components array.
 *
 * Body: { to: string, templateName: string, variables: Record<string,string> }
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { sendTemplateMessage } from '@/lib/whatsapp/sendMessage';
import { getTemplateDefinition } from '@/lib/whatsapp/templates';
import type { TemplateComponent } from '@/lib/whatsapp/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAdminAuth(async (req: NextRequest): Promise<NextResponse> => {
  let body: { to?: string; templateName?: string; variables?: Record<string, string>; languageCode?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }

  const { to, templateName, variables = {}, languageCode = 'en' } = body;
  if (!to || !templateName) {
    return NextResponse.json({ error: 'to and templateName are required' }, { status: 400 });
  }

  // Build components from variable map
  const def = getTemplateDefinition(templateName);
  const params = def
    ? Object.keys(def.variables)
        .sort((a, b) => Number(a) - Number(b))
        .map(key => ({ type: 'text' as const, text: variables[def.variables[key]] ?? variables[key] ?? '' }))
    : Object.values(variables).map(v => ({ type: 'text' as const, text: v }));

  const components: TemplateComponent[] = params.length > 0
    ? [{ type: 'body', parameters: params }]
    : [];

  const result = await sendTemplateMessage({
    to,
    templateName,
    languageCode,
    components,
    relatedService: 'admin',
    sentByAdmin: true,
  });

  return NextResponse.json({ ok: result.success, wamid: result.wamid, error: result.error });
}, 'settings');
