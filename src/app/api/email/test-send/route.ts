import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { sendEmail, EmailSender } from '@/lib/mail/mailgun';
import { requireAdmin } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Test-send endpoint — requires admin auth.
 * Sends the template with test variable values to the specified email.
 *
 * Body:
 * {
 *   testEmail: string
 *   templateId: string
 *   variables?: Record<string, string>
 *   subject?: string    — override
 *   from?: string       — override sender key
 * }
 */
export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;
  const decoded = authResult.decoded;

  try {
    const { testEmail, templateId, variables, subject, from } = await request.json();

    if (!testEmail) return NextResponse.json({ error: 'testEmail is required.' }, { status: 400 });
    if (!templateId) return NextResponse.json({ error: 'templateId is required.' }, { status: 400 });

    const db = getDb();
    const snap = await db.doc(`system/settings/email_templates/${templateId}`).get();
    if (!snap.exists) return NextResponse.json({ error: `Template "${templateId}" not found.` }, { status: 404 });

    const tpl = snap.data()!;
    const resolvedFrom = from || tpl.fromSender || 'noreply';
    const resolvedSubject = `[TEST] ${subject || tpl.subject}`;

    const result = await sendEmail({
      to: testEmail,
      subject: resolvedSubject,
      html: tpl.htmlContent || '',
      templateName: tpl.name || templateId,
      from: resolvedFrom as EmailSender | string,
      variables: variables || {},
      metadata: { testSend: true, sentBy: decoded.email },
    });

    return NextResponse.json(result);

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
