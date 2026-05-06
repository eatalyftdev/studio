/**
 * @fileOverview POST /api/whatsapp/send
 *
 * Sends a WhatsApp message via Meta Cloud API (sole transport layer — WAHA retired).
 * Optionally renders a named template before sending.
 * Persists outgoing message to the CRM for admin visibility.
 *
 * Body: { to: string, body: string, template?: string, params?: Record<string,string|number> }
 *
 * @security Firebase Bearer token required
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { sendText, buildTemplateMessage, type WaTemplate } from '@/lib/meta-whatsapp';
import { saveOutgoingMessage } from '@/lib/whatsapp-crm';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  to:       z.string().min(6),
  body:     z.string().max(4096).optional().default(''),
  template: z.string().optional(),
  params:   z.record(z.union([z.string(), z.number()])).optional(),
});

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ success: false, message: 'Corps JSON invalide.' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, message: parsed.error.issues[0]?.message ?? 'Paramètres invalides.' },
      { status: 400 },
    );
  }

  const { to, body: rawBody, template, params = {} } = parsed.data;

  /* Build the message text — template takes precedence over raw body */
  let messageText = rawBody;
  if (template) {
    try {
      messageText = buildTemplateMessage(template as WaTemplate, params as Record<string, string | number>);
    } catch {
      messageText = rawBody;
    }
  }

  if (!messageText.trim()) {
    return NextResponse.json({ success: false, message: 'Message vide.' }, { status: 400 });
  }

  const result = await sendText(to, messageText);

  /* Persist to CRM (fire-and-forget) */
  saveOutgoingMessage({
    wa_id:  to,
    wam_id: result.messageId ?? null,
    type:   'text',
    text:   messageText,
    status: result.success ? 'sent' : 'failed',
  }).catch(() => {});

  if (!result.success) {
    return NextResponse.json(
      { success: false, message: result.error ?? "Échec d'envoi via Meta API." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    success:   true,
    provider:  'meta',
    messageId: result.messageId,
  });
}
