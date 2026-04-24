/**
 * @fileOverview Developer helper — sample payloads + one-click test fire.
 *
 *   GET  /api/email/triggers/samples         — returns all sample JSON payloads
 *   POST /api/email/triggers/samples         — body: { event, recipientEmail? }
 *      Fires the matching event using the sample payload (recipient overridable).
 *      Useful for end-to-end verification of the email pipeline in dev/staging.
 */

import { NextRequest, NextResponse } from 'next/server';
import { SAMPLE_PAYLOADS, type SamplePayloadKey } from '@/lib/mail/sample-payloads';
import { triggerEmailEvent, type EmailEventName } from '@/lib/mail/triggers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    events: Object.keys(SAMPLE_PAYLOADS),
    samples: SAMPLE_PAYLOADS,
  });
}

export async function POST(req: NextRequest) {
  try {
    const { event, recipientEmail } = await req.json();
    if (!event || !(event in SAMPLE_PAYLOADS)) {
      return NextResponse.json(
        { error: 'INVALID_EVENT', supported: Object.keys(SAMPLE_PAYLOADS) },
        { status: 400 }
      );
    }
    const sample = SAMPLE_PAYLOADS[event as SamplePayloadKey];
    const payload = recipientEmail
      ? { ...sample, recipientEmail }
      : sample;

    const result = await triggerEmailEvent(event as EmailEventName, payload);
    return NextResponse.json({ event, payload, result });
  } catch (e: any) {
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: e.message },
      { status: 500 }
    );
  }
}
