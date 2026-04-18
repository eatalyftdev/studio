export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

/**
 * POST /api/agency/validate-ticket
 *
 * Server-side ticket validation with anti-fraud protection.
 * Reads from the `bus` collection (existing ticket convention).
 *
 * Body: { ticketId }
 *
 * Caller must be authenticated (any agency_manager or sub_agent).
 *
 * Returns:
 *   200 { success: true, ticket: {...}, message: 'Valid — checked in' }
 *   400 { success: false, error: 'Already used' | 'Ticket cancelled' | ... }
 *   404 { success: false, error: 'Ticket not found' }
 */
export async function POST(request: NextRequest) {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const scannerUid = tokenResult.decoded.uid;

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  let body: any;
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
    // Run in a Firestore transaction to prevent race conditions
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ticketRef);

      if (!snap.exists) {
        return { ok: false, status: 404, error: 'Ticket not found in system. This may be a counterfeit.' };
      }

      const data = snap.data()!;

      // Anti-fraud: already checked in
      if (data.checkedIn === true) {
        return {
          ok: false,
          status: 400,
          error: 'Already used',
          ticket: { id: snap.id, ...data },
        };
      }

      // Payment check
      if (data.paymentStatus && data.paymentStatus !== 'paid' && data.paymentStatus !== 'confirmed') {
        return {
          ok: false,
          status: 400,
          error: `Payment not confirmed (status: ${data.paymentStatus})`,
          ticket: { id: snap.id, ...data },
        };
      }

      // Status check
      if (data.status === 'cancelled' || data.status === 'refunded') {
        return {
          ok: false,
          status: 400,
          error: `Ticket is ${data.status}. Entry denied.`,
          ticket: { id: snap.id, ...data },
        };
      }

      // Mark as checked in inside the transaction
      tx.update(ticketRef, {
        checkedIn: true,
        checkedInAt: FieldValue.serverTimestamp(),
        checkedInBy: scannerUid,
      });

      return { ok: true, ticket: { id: snap.id, ...data } };
    });

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error, ticket: result.ticket ?? null },
        { status: result.status }
      );
    }

    // At this point result.ok is true — ticket is guaranteed to be defined
    const ticket = result.ticket!;

    // Write audit log outside the transaction (non-blocking)
    const agencyId = ticket.agencyId || '';
    const stationId = ticket.stationId || '';

    db.collection('audits').add({
      action: 'ticket_validated',
      ticketId,
      agencyId,
      stationId,
      tripId: ticket.tripId || '',
      userId: scannerUid,
      customerName: ticket.customerName || '',
      timestamp: FieldValue.serverTimestamp(),
    }).catch((e) => logger.warn('validate-ticket: audit write failed', { extra: { err: e.message } }));

    logger.info('validate-ticket: success', { userId: scannerUid, extra: { ticketId, agencyId } });

    return NextResponse.json({
      success: true,
      message: 'Valid — checked in',
      ticket: result.ticket,
    });
  } catch (err: any) {
    logger.error('validate-ticket: error', { userId: scannerUid, extra: { err: err.message, ticketId } });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
