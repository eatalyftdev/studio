import { NextRequest, NextResponse } from 'next/server';
import { sendWhatsApp } from '@/api/whatsapp/twilio';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


export async function POST(request: NextRequest) {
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
  } catch (error) {
    console.error('Error in /api/whatsapp/send:', error);
    return NextResponse.json({ success: false, message: (error as Error).message }, { status: 500 });
  }
}
