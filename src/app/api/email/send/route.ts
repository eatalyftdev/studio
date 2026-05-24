import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import type { EmailSender } from '@/lib/mail/mailgun';
import { getAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Generic email send endpoint.
 *
 * Sends an email using a stored Supabase template or raw HTML,
 * with full {{variable}} substitution and multi-sender support.
 *
 * Body:
 * {
 *   to: string              — recipient
 *   templateId?: string     — Supabase email_templates UUID
 *   subject?: string        — override or use template subject
 *   html?: string           — raw HTML (used if no templateId)
 *   from?: EmailSender | string  — sender key or full email
 *   variables?: Record<string, string>
 * }
 */
export async function POST(request: NextRequest) {
  const { requireAdmin, serverRateLimit, getClientIp } = await import('@/lib/api-auth');
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/email/send', 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many requests.' }, { status: 429 });
  }
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  try {
    const { to, templateId, subject, html, from, variables } = await request.json();

    if (!to) return NextResponse.json({ error: 'Recipient (to) is required.' }, { status: 400 });

    let resolvedHtml    = html || '';
    let resolvedSubject = subject || '(No Subject)';
    let templateName    = templateId || 'custom';

    if (templateId) {
      const admin = getAdminClient();
      if (!admin) {
        return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
      }
      const { data: tpl, error: tplErr } = await admin
        .from('email_templates')
        .select('name, subject, html_content')
        .eq('id', templateId)
        .single();

      if (tplErr || !tpl) {
        return NextResponse.json({ error: `Template "${templateId}" not found.` }, { status: 404 });
      }
      resolvedHtml    = tpl.html_content || '';
      resolvedSubject = subject || tpl.subject || '(No Subject)';
      templateName    = tpl.name || templateId;
    }

    if (!resolvedHtml) {
      return NextResponse.json({ error: 'No HTML content. Provide templateId or html.' }, { status: 400 });
    }

    const result = await sendEmail({
      to,
      subject:      resolvedSubject,
      html:         resolvedHtml,
      templateName,
      from:         from as EmailSender | string,
      variables:    variables || {},
    });

    return NextResponse.json(result);

  } catch (error) {
    return NextResponse.json({ error: 'Internal error.' }, { status: 500 });
  }
}
