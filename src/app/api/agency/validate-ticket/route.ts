export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

type TicketData = {
  id: string;
  checkedIn?: boolean;
  checkedInAt?: unknown;
  paymentStatus?: string;
  status?: string;
  agencyId?: string;
  stationId?: string;
  tripId?: string;
  customerName?: string;
  seatNumber?: string;
  from?: string;
  to?: string;
  [key: string]: unknown;
};

type TxResult =
  | { ok: false; status: number; error: string; ticket?: TicketData }
  | { ok: true; ticket: TicketData };

/**
 * POST /api/agency/validate-ticket
 *
 * Server-side ticket validation with anti-fraud protection.
 * Reads from the `bus` collection (existing ticket convention).
 *
 * Body: { ticketId }
 *
 * Caller must be authenticated (any agency_manager or sub_agent).
 */
export async function POST(request: NextRequest) {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const scannerUid = tokenResult.decoded.uid;

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  let body: { ticketId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const { ticketId } = body;
  if (!ticketId) {
    return NextResponse.json({ success: false, error: 'ticketId is required' }, { status: 400 });
  }

  const ticketRef = db.collection('bus').doc(ticketId);

  try {
    const result: TxResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ticketRef);

      if (!snap.exists) {
        return { ok: false, status: 404, error: 'Ticket not found in system. This may be a counterfeit.' };
      }

      const data = snap.data() as Omit<TicketData, 'id'>;
      const ticket: TicketData = { id: snap.id, ...data };

      // Anti-fraud: already checked in
      if (ticket.checkedIn === true) {
        return { ok: false, status: 400, error: 'Already used', ticket };
      }

      // Payment check
      if (ticket.paymentStatus && ticket.paymentStatus !== 'paid' && ticket.paymentStatus !== 'confirmed') {
        return {
          ok: false,
          status: 400,
          error: `Payment not confirmed (status: ${ticket.paymentStatus})`,
          ticket,
        };
      }

      // Status check
      if (ticket.status === 'cancelled' || ticket.status === 'refunded') {
        return { ok: false, status: 400, error: `Ticket is ${ticket.status}. Entry denied.`, ticket };
      }

      // Mark as checked in inside the transaction
      tx.update(ticketRef, {
        checkedIn: true,
        checkedInAt: FieldValue.serverTimestamp(),
        checkedInBy: scannerUid,
      });

      return { ok: true, ticket };
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error, ticket: result.ticket ?? null },
        { status: result.status }
      );
    }

    // result.ok is true — ticket is guaranteed
    const { ticket } = result;
    const agencyId = ticket.agencyId || '';
    const stationId = ticket.stationId || '';

    // Write audit log outside the transaction (non-blocking)
    db.collection('audits').add({
      action: 'ticket_validated',
      ticketId,
      agencyId,
      stationId,
      tripId: ticket.tripId || '',
      userId: scannerUid,
      customerName: ticket.customerName || '',
      timestamp: FieldValue.serverTimestamp(),
    }).catch((e: Error) => logger.warn('validate-ticket: audit write failed', { extra: { err: e.message } }));

    logger.info('validate-ticket: success', { userId: scannerUid, extra: { ticketId, agencyId } });

    return NextResponse.json({ success: true, message: 'Valid — checked in', ticket });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    logger.error('validate-ticket: error', { userId: scannerUid, extra: { err: message, ticketId } });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
