import { NextRequest, NextResponse } from 'next/server';
import { verifyTicketToken } from '@/lib/tickets/qr-token';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

/**
 * GET /api/tickets/[ticketId]/qr.png?t=<signed token>
 *
 * Public (mail clients fetch it without auth) but token-gated: the token is
 * HMAC-signed, expires, and its bookingId must match the path.
 *
 * The QR encodes THAT opaque token (`eyt1.…`) — nothing else. A QR in an email
 * or a PDF is trivially forwarded, screenshotted or photographed, so it must
 * carry no personal data: only a booking id, an expiry and an unforgeable
 * signature. The scanning endpoint (`POST /api/agency/validate-ticket`) verifies
 * the signature, resolves the ticket, enforces agency/station/trip scope and
 * returns the passenger name and seat to the authorized scanner only.
 */
export async function GET(request: NextRequest) {
  const ticketId = request.nextUrl.pathname.split('/').at(-2) ?? '';
  const token = request.nextUrl.searchParams.get('t') || '';
  const claimed = verifyTicketToken(token);
  if (!claimed || claimed.bookingId !== ticketId) {
    return new NextResponse('forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const { default: QRCode } = await import('qrcode');
    const png = await QRCode.toBuffer(token, {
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
