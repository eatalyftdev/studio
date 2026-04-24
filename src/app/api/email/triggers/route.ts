/**
 * @fileOverview Unified event-driven email trigger endpoint.
 *
 * POST /api/email/triggers
 *   { event: "rideBooked" | "foodOrdered" | "parcelCreated" | "busTicketBooked" | "walletFunded",
 *     payload: { recipientEmail, userName, bookingId, ... } }
 *
 * Validates the booking/payment status and required fields, generates dynamic
 * content (including a QR code for bus tickets), and dispatches via Mailgun.
 * All sends are logged in Firestore `email_logs` collection.
 */

import { NextRequest, NextResponse } from 'next/server';
import { triggerEmailEvent, type EmailEventName } from '@/lib/mail/triggers';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SUPPORTED: EmailEventName[] = [
  'rideBooked',
  'foodOrdered',
  'parcelCreated',
  'busTicketBooked',
  'walletFunded',
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { event, payload } = body || {};

    if (!event || !SUPPORTED.includes(event)) {
      return NextResponse.json(
        { error: 'INVALID_EVENT', message: `event must be one of: ${SUPPORTED.join(', ')}` },
        { status: 400 }
      );
    }
    if (!payload || typeof payload !== 'object') {
      return NextResponse.json(
        { error: 'INVALID_PAYLOAD', message: 'payload object is required' },
        { status: 400 }
      );
    }

    const result = await triggerEmailEvent(event as EmailEventName, payload);

    if (!result.success) {
      const status = result.skipped ? 422 : 500;
      return NextResponse.json(
        { event, ok: false, skipped: result.skipped ?? false, error: result.error },
        { status }
      );
    }
    return NextResponse.json({ event, ok: true, id: result.id });

  } catch (e: any) {
    logger.error('[EmailTrigger] Unhandled error', {
      route: '/api/email/triggers',
      extra: { error: e.message },
    });
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: e.message },
      { status: 500 }
    );
  }
}

/** GET — list supported events and required fields (developer reference) */
export async function GET() {
  return NextResponse.json({
    supportedEvents: SUPPORTED,
    docs: '/api/email/triggers/samples',
    schemas: {
      rideBooked: {
        required: ['recipientEmail', 'userName', 'bookingId', 'pickupLocation', 'dropoffLocation', 'dateTime', 'totalAmount', 'paymentMethod'],
        optional: ['driverName', 'vehicleDetails', 'eta', 'trackingUrl', 'status'],
      },
      foodOrdered: {
        required: ['recipientEmail', 'userName', 'bookingId', 'restaurantName', 'orderItems', 'deliveryAddress', 'estimatedDeliveryTime', 'totalAmount', 'paymentMethod'],
        optional: ['trackingUrl', 'status'],
      },
      parcelCreated: {
        required: ['recipientEmail', 'userName', 'bookingId', 'referenceCode', 'senderName', 'senderPhone', 'receiverName', 'receiverPhone', 'pickupLocation', 'dropoffLocation', 'parcelDescription', 'totalAmount', 'paymentMethod'],
        optional: ['trackingUrl', 'status'],
      },
      busTicketBooked: {
        required: ['recipientEmail', 'userName', 'bookingId', 'referenceCode', 'busCompany', 'pickupLocation', 'dropoffLocation', 'departureDateTime', 'seatNumber', 'totalAmount', 'paymentMethod'],
        optional: ['downloadUrl', 'status'],
        notes: 'A QR code is auto-generated and embedded as base64 PNG.',
      },
      walletFunded: {
        required: ['recipientEmail', 'userName', 'transactionId', 'amount', 'paymentMethod', 'dateTime'],
        optional: ['previousBalance', 'newBalance', 'status'],
      },
    },
  });
}
