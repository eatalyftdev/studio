import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { verifyTicketToken } from '@/lib/tickets/qr-token';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

/**
 * GET /api/tickets/[ticketId]/qr.png?t=<signed token>
 *
 * Public (mail clients fetch it without auth) but token-gated: the token is
 * HMAC-signed and expires, and its bookingId must match the path. The QR
 * encodes the ticket's identity details as the scanner's v2 JSON payload
 * (`{ bookingId, agencyId, stationId, tripId, ... }`) so a sub-agent can scan
 * and validate it with `POST /api/agency/validate-ticket`. No phone or amount.
 */
export async function GET(request: NextRequest) {
  const ticketId = request.nextUrl.pathname.split('/').at(-2) ?? '';
  const token = request.nextUrl.searchParams.get('t') || '';
  const claimed = verifyTicketToken(token);
  if (!claimed || claimed.bookingId !== ticketId) {
    return new NextResponse('forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }

  const payload: Record<string, unknown> = { bookingId: ticketId };
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('bus').doc(ticketId).get();
      if (snap.exists) {
        const t = snap.data() as Record<string, unknown>;
        const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
        Object.assign(payload, {
          agencyId: str(t.agencyId),
          stationId: str(t.stationId),
          tripId: str(t.tripId),
          seatNumber: str(t.seatNumber),
          ticketRef: str(t.ticketCode),
          passengerName: str(t.customerName),
          origin: str(t.from),
          destination: str(t.to),
        });
      }
    }
  } catch { /* details are best-effort; the bookingId alone still validates */ }

  try {
    const png = await QRCode.toBuffer(JSON.stringify(payload), {
      type: 'png',
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'Q',
    });
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=60' },
    });
  } catch {
    return new NextResponse('error', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
