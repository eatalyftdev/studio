/**
 * @fileOverview QR / Barcode generator for embeddable email content.
 *
 * Returns a `data:image/png;base64,...` string that can be embedded directly
 * inside an <img src="..."> tag in an HTML email. Works in Gmail, Outlook,
 * Apple Mail, and most major clients without external hosting.
 */

import QRCode from 'qrcode';

export interface QrOptions {
  /** Pixel size of the rendered QR (default: 400) */
  size?: number;
  /** Hex foreground colour (default: brand dark) */
  dark?: string;
  /** Hex background colour (default: white) */
  light?: string;
  /** Error-correction level: L | M | Q | H (default: Q — good for ticket scans) */
  level?: 'L' | 'M' | 'Q' | 'H';
  /** Quiet-zone margin in modules (default: 2) */
  margin?: number;
}

/**
 * Generates a QR code as a base64-encoded PNG data URL.
 * Safe to embed directly in email HTML.
 */
export async function generateQrDataUrl(
  payload: string,
  opts: QrOptions = {}
): Promise<string> {
  if (!payload || typeof payload !== 'string') {
    throw new Error('QR payload must be a non-empty string');
  }
  return QRCode.toDataURL(payload, {
    width: opts.size ?? 400,
    margin: opts.margin ?? 2,
    errorCorrectionLevel: opts.level ?? 'Q',
    color: {
      dark: opts.dark ?? '#1c2434',
      light: opts.light ?? '#ffffff',
    },
  });
}

/**
 * Builds a structured ticket payload (compact JSON) suitable for embedding
 * into a QR. Scanners that read this can validate the ticket against the
 * `bookingId` + `referenceCode` pair on the boarding endpoint.
 */
export function buildTicketPayload(input: {
  bookingId: string;
  referenceCode: string;
  passengerName: string;
  seatNumber: string | string[];
  departureDateTime: string;
  pickupLocation: string;
  dropoffLocation: string;
}): string {
  return JSON.stringify({
    v: 1,
    type: 'eatalyft-bus-ticket',
    bid: input.bookingId,
    ref: input.referenceCode,
    pax: input.passengerName,
    seat: input.seatNumber,
    dep: input.departureDateTime,
    from: input.pickupLocation,
    to: input.dropoffLocation,
  });
}
