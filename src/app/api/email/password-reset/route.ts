
import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Password Reset Dispatch Hub.
 * Triggers a secure recovery manifest via Mailgun.
 */
export async function POST(request: NextRequest) {
  try {
    const { email, resetUrl } = await request.json();

    if (!email || !resetUrl) {
      return NextResponse.json({ error: "Missing parameters." }, { status: 400 });
    }

    const result = await sendEmail({
      to: email,
      subject: "Security Protocol: Reset Your Access Key 🔐",
      html: templates.passwordReset(resetUrl),
      templateName: 'password_reset',
      metadata: { type: 'recovery' }
    });

    return NextResponse.json(result);

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
