
import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Registration Welcome Dispatch.
 * Synchronizes with the User Signup flow to welcome new nodes.
 */
export async function POST(request: NextRequest) {
  try {
    const { email, name } = await request.json();

    if (!email || !name) {
      return NextResponse.json({ error: "Missing parameters." }, { status: 400 });
    }

    const result = await sendEmail({
      to: email,
      subject: "Welcome to the Horizon Ecosystem! 🚀",
      html: templates.welcome(name),
      templateName: 'welcome',
      metadata: { source: 'signup_terminal' }
    });

    return NextResponse.json(result);

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
