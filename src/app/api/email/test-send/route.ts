import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import type { EmailSender } from '@/lib/mail/mailgun';
import { getAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Test-send endpoint — requires admin auth.
 * Sends the template with test variable values to the specified email.
 * Loads template from Supabase email_templates table.
 *
 * Body:
 * {
 *   testEmail: string
 *   templateId: string     — Supabase UUID
 *   variables?: Record<string, string>
 *   subject?: string       — override
 *   from?: string          — override sender key
 * }
 */
export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;
  const decoded = authResult.decoded;

  try {
    const { testEmail, templateId, variables, subject, from } = await request.json();

    if (!testEmail)   return NextResponse.json({ error: 'testEmail is required.' },   { status: 400 });
    if (!templateId)  return NextResponse.json({ error: 'templateId is required.' },  { status: 400 });

    const admin = getAdminClient();
    if (!admin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });

    const { data: tpl, error: tplErr } = await admin
      .from('email_templates')
      .select('name, subject, html_content, from_sender')
      .eq('id', templateId)
      .single();

    if (tplErr || !tpl) {
      return NextResponse.json({ error: `Template "${templateId}" not found.` }, { status: 404 });
    }

    const resolvedFrom    = from || tpl.from_sender || 'noreply';
    const resolvedSubject = `[TEST] ${subject || tpl.subject}`;

    const result = await sendEmail({
      to:           testEmail,
      subject:      resolvedSubject,
      html:         tpl.html_content || '',
      templateName: tpl.name || templateId,
      from:         resolvedFrom as EmailSender | string,
      variables:    variables || {},
      metadata:     { testSend: true, sentBy: decoded.email },
    });

    return NextResponse.json(result);

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }, { status: 500 });
  }
}
