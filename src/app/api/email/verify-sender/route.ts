import { NextRequest, NextResponse } from 'next/server';
import { getAuth, getDb } from '@/ai/firebase';
import { sendEmail } from '@/lib/mail/mailgun';
import { DEFAULT_SENDERS, type EmailSender } from '@/lib/mail/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Quick connection-test per individual sender.
 * Sends a minimal diagnostic email so the admin can confirm each
 * sender address is wired correctly through the Mailgun API.
 *
 * Body: { testEmail: string, senderKey: EmailSender }
 * Requires: Authorization: Bearer <admin-id-token>
 */
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

    const auth = getAuth();
    const decoded = await auth.verifyIdToken(token).catch(() => null);
    if (!decoded) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 401 });

    const { testEmail, senderKey } = await request.json();
    if (!testEmail) return NextResponse.json({ error: 'testEmail required' }, { status: 400 });
    if (!senderKey) return NextResponse.json({ error: 'senderKey required' }, { status: 400 });

    const validKeys = Object.keys(DEFAULT_SENDERS);
    if (!validKeys.includes(senderKey)) {
      return NextResponse.json({ error: `Invalid sender key. Must be one of: ${validKeys.join(', ')}` }, { status: 400 });
    }

    const senderLabel = DEFAULT_SENDERS[senderKey as EmailSender]?.displayName || senderKey;

    const html = `
<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  body{font-family:Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f0f4f8}
  .w{padding:40px 16px}
  .c{max-width:600px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0}
  .h{padding:36px;text-align:center;background:#1c2434}
  .logo{font-size:20px;font-weight:900;color:#fff;text-transform:uppercase}
  .ct{padding:36px;line-height:1.7}
  h2{font-size:22px;font-weight:900;margin:0 0 12px;color:#1c2434}
  p{margin:0 0 12px;color:#475569;font-size:14px}
  .pill{display:inline-block;padding:4px 12px;background:#dcfce7;color:#166534;border-radius:8px;font-size:11px;font-weight:900;text-transform:uppercase;margin-bottom:16px}
  .meta{background:#f8fafc;border-radius:12px;padding:16px;margin-top:20px;font-size:11px;color:#64748b}
  .ft{padding:20px;text-align:center;font-size:10px;color:#64748b;background:#f8fafc;border-top:1px solid #e2e8f0;text-transform:uppercase}
</style>
</head><body>
<div class="w"><div class="c">
<div class="h"><div class="logo">⚡ EATALYFT</div></div>
<div class="ct">
<div class="pill">✅ Sender Verified</div>
<h2>Connection Test Passed</h2>
<p>This message confirms the <strong>${senderKey}</strong> sender address is correctly configured and sending through your Mailgun API.</p>
<div class="meta">
  <strong>Sender Key:</strong> ${senderKey}<br>
  <strong>Display Name:</strong> ${senderLabel}<br>
  <strong>Sent By:</strong> ${decoded.email}<br>
  <strong>Timestamp:</strong> ${new Date().toISOString()}
</div>
</div>
<div class="ft">EataLyft Admin — Email System Test</div>
</div></div>
</body></html>`;

    const result = await sendEmail({
      to: testEmail,
      subject: `[Sender Test] ${senderLabel} — ${senderKey}@domain`,
      html,
      templateName: `__sender_test_${senderKey}`,
      from: senderKey as EmailSender,
      metadata: { senderTest: true, senderKey, sentBy: decoded.email },
    });

    return NextResponse.json(result);

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
