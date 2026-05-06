/**
 * @fileOverview POST /api/whatsapp/send
 *
 * Sends a WhatsApp message and persists the outgoing message to the CRM.
 * Primary:  WAHA self-hosted gateway (port 3005)
 * Fallback: Twilio WhatsApp
 *
 * Body: { to: string, body: string, template?: string, params?: Record<string,string> }
 *
 * @security Firebase Bearer token required
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { wahaClient } from '@/lib/waha';
import { saveOutgoingMessage } from '@/lib/whatsapp-crm';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  to:       z.string().min(6),
  body:     z.string().min(1).max(4096),
  template: z.string().optional(),
  params:   z.record(z.string()).optional(),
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

  const { to, body } = parsed.data;

  /* ── 1. Try WAHA gateway ─────────────────────────────────────────────── */
  try {
    const wahaResult = await wahaClient(to, body);
    if (wahaResult.success) {
      /* Persist outgoing to CRM (fire-and-forget) */
      saveOutgoingMessage({
        wa_id: to,
        wam_id: wahaResult.messageId ?? null,
        type: 'text',
        text: body,
        status: 'sent',
      }).catch(() => {});

      return NextResponse.json({
        success: true,
        provider: 'waha',
        messageId: wahaResult.messageId,
      });
    }
  } catch { /* fall through to Twilio */ }

  /* ── 2. Fallback: Twilio ─────────────────────────────────────────────── */
  try {
    const { sendWhatsApp } = await import('@/api/whatsapp/twilio');
    const result = await sendWhatsApp(to, body);
    if (result.success) {
      saveOutgoingMessage({
        wa_id: to,
        wam_id: result.sid ?? null,
        type: 'text',
        text: body,
        status: 'sent',
      }).catch(() => {});

      return NextResponse.json({ success: true, provider: 'twilio', sid: result.sid });
    }
    /* Number has no WhatsApp — persist as failed so agents can see it */
    saveOutgoingMessage({
      wa_id: to,
      wam_id: null,
      type: 'text',
      text: body,
      status: 'failed',
    }).catch(() => {});

    return NextResponse.json({
      success: false,
      message: 'Envoi ignoré (numéro non WhatsApp).',
      skipped: true,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Échec d'envoi. Veuillez réessayer." },
      { status: 500 },
    );
  }
}
