import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';
import { serverRateLimit, getClientIp } from '@/lib/api-auth';
import { validateBody, z, EmailSchema } from '@/lib/validate';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const Schema = z.object({
  email: EmailSchema,
  name: z.string().min(1).max(120),
});

/**
 * @fileOverview Registration Welcome Dispatch.
 * Synchronizes with the User Signup flow to welcome new nodes.
 * Rate-limited: 5 welcome emails per IP per hour to prevent spam.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/email/register', 5, 3_600_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many requests.' }, { status: 429 });
  }

  const result = await validateBody(request, Schema);
  if (!result.success) return result.response;
  const { email, name } = result.data;

  try {
    const sent = await sendEmail({
      to: email,
      subject: "Welcome to the Horizon Ecosystem! 🚀",
      html: templates.welcome(name),
      templateName: 'welcome',
      metadata: { source: 'signup_terminal' },
    });
    return NextResponse.json(sent);
  } catch {
    return NextResponse.json({ error: 'Internal error.' }, { status: 500 });
  }
}
