import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';
import { serverRateLimit, getClientIp } from '@/lib/api-auth';
import { validateBody, z, EmailSchema, UrlSchema } from '@/lib/validate';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const Schema = z.object({
  email: EmailSchema,
  resetUrl: UrlSchema,
});

/**
 * @fileOverview Password Reset Dispatch Hub.
 * Triggers a secure recovery manifest via Mailgun.
 * Strictly rate-limited: 3 reset emails per IP per hour.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/email/password-reset', 3, 3_600_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many requests.' }, { status: 429 });
  }

  const result = await validateBody(request, Schema);
  if (!result.success) return result.response;
  const { email, resetUrl } = result.data;

  try {
    const sent = await sendEmail({
      to: email,
      subject: "Security Protocol: Reset Your Access Key 🔐",
      html: templates.passwordReset(resetUrl),
      templateName: 'password_reset',
      metadata: { type: 'recovery' },
    });
    return NextResponse.json(sent);
  } catch {
    return NextResponse.json({ error: 'Internal error.' }, { status: 500 });
  }
}
