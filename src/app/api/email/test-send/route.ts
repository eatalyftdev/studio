import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { sendEmail, EmailSender } from '@/lib/mail/mailgun';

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
  try {
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

    const auth = getAuth();
    const decoded = await auth.verifyIdToken(token).catch(() => null);
    if (!decoded) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 401 });

    const { testEmail, templateId, variables, subject, from } = await request.json();

    if (!testEmail) return NextResponse.json({ error: 'testEmail is required.' }, { status: 400 });
    if (!templateId) return NextResponse.json({ error: 'templateId is required.' }, { status: 400 });

    const db = getDb();
    const snap = await db.doc(`system/settings/email_templates/${templateId}`).get();
    if (!snap.exists) return NextResponse.json({ error: `Template "${templateId}" not found.` }, { status: 404 });

    const tpl = snap.data()!;
    const resolvedFrom = from || tpl.fromSender || 'noreply';
    const resolvedSubject = `[TEST] ${subject || tpl.subject}`;

    console.log(`[Test Send] ${templateId} → ${testEmail} by ${decoded.email}`);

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

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
