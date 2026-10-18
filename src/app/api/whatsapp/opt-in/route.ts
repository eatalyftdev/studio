/**
 * POST /api/whatsapp/opt-in
 * PUT  /api/whatsapp/opt-in  — opt-out (body: { optOut: true })
 *
 * Manages WhatsApp notification consent for a user.
 * Requires a valid session (Firebase token).
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { optIn, optOut } from '@/lib/whatsapp/contacts';
import { sendTemplateMessage } from '@/lib/whatsapp/sendMessage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  let body: { phone?: string; name?: string; optOut?: boolean };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }

  const phone = body.phone;
  if (!phone) return NextResponse.json({ error: 'phone is required' }, { status: 400 });

  if (body.optOut) {
    await optOut(phone);
    return NextResponse.json({ ok: true, action: 'opted_out' });
  }

  await optIn(phone, body.name, authResult.decoded.uid);

  // Send opt-in confirmation template (awaited: no detached work after response)
  await sendTemplateMessage({
    to: phone,
    templateName: 'eatalyft_optin_confirm',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [{ type: 'text', text: body.name ?? 'there' }],
    }],
    relatedService: 'admin',
    userId: authResult.decoded.uid,
  }).catch(() => {});

  return NextResponse.json({ ok: true, action: 'opted_in' });
}

export async function PUT(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  let body: { phone?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }

  if (!body.phone) return NextResponse.json({ error: 'phone is required' }, { status: 400 });
  await optOut(body.phone);
  return NextResponse.json({ ok: true, action: 'opted_out' });
}
