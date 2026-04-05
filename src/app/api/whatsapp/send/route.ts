import { NextRequest, NextResponse } from 'next/server';
import { sendWhatsApp } from '@/api/whatsapp/twilio';
import { verifyToken } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  try {
    const { to, body } = await request.json();

    if (!to || !body) {
      return NextResponse.json({ success: false, message: 'Missing "to" or "body" in request.' }, { status: 400 });
    }

    const result = await sendWhatsApp(to, body);

    if (result.success) {
      return NextResponse.json({ success: true, sid: result.sid });
    } else {
      return NextResponse.json({ success: false, message: 'Skipped sending message.', skipped: true }, { status: 200 });
    }
  } catch {
    return NextResponse.json({ success: false, message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
