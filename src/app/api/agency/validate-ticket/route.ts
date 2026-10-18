export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { parseQrPayload, QrParseError } from '@/lib/bus/tickets';
import { verifyTicketToken } from '@/lib/tickets/qr-token';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  ticketId: z.string().trim().max(128).optional(),
  qrPayload: z.string().trim().max(4096).optional(),
  /** Expected trip id (from the departure being boarded) — must match the ticket. */
  tripId: z.string().trim().max(128).optional(),
}).refine((v) => v.ticketId || v.qrPayload, { message: 'ticketId or qrPayload is required' });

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

/** Fire-and-forget mirror into the immutable Supabase activity log. */
function mirrorActivityLog(entry: {
  actorId: string;
  actorRole: string;
  action: string;
  entityId: string;
  agencyId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
}): void {
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb) return;
      await sb.from('activity_logs').insert({
        actor_id: entry.actorId,
        actor_role: entry.actorRole,
        action: entry.action,
        entity_type: 'ticket',
        entity_id: entry.entityId,
        agency_id: entry.agencyId,
        before: entry.before,
        after: entry.after,
        ip: entry.ip,
      });
    } catch {
      // Non-blocking: Firestore `audits` remains the primary trail.
    }
  })();
}

/**
 * POST /api/agency/validate-ticket
 *
 * Station-locked ticket validation with anti-fraud protection.
 * Reads from the `bus` collection.
 *
 * Body: { ticketId } OR { qrPayload: string (JSON) } [+ tripId to pin the departure]
 *   qrPayload format v2: { bookingId, agencyId, stationId, tripId, ... }
 *
 * Caller must be authenticated (any agency_manager, sub_agent, station staff).
 * The scanner's stationId is loaded from their Firestore user profile.
 * Rate limited: 60 scans/min/IP. Every outcome is audit-logged (Firestore
 * `audits` + immutable Supabase `activity_logs`) with the scanner IP.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/agency/validate-ticket', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const scannerUid = tokenResult.decoded.uid;

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  let body: z.infer<typeof BodySchema>;
  try {
    body = BodySchema.parse(await request.json());
  } catch (err) {
    const msg = err instanceof z.ZodError
      ? (err.issues[0]?.message ?? 'Invalid input')
      : 'Invalid JSON body';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }

  // Signed QR tokens (ITEM 11): `eyt1.<payload>.<sig>` carry only the
  // bookingId (opaque, no PII). Verify, then treat as the ticket id.
  let qrPayloadValue = body.qrPayload;
  let ticketIdValue = body.ticketId;
  if (qrPayloadValue && qrPayloadValue.startsWith('eyt1.')) {
    const claimed = verifyTicketToken(qrPayloadValue);
    if (!claimed) {
      return NextResponse.json({ success: false, error: 'Unrecognised ticket code.' }, { status: 400 });
    }
    ticketIdValue = claimed.bookingId;
    qrPayloadValue = undefined;
  }

  // Parse QR payload (v2 structured) or fall back to raw ticketId (v1 legacy).
  let qr;
  try {
    qr = parseQrPayload({ ticketId: ticketIdValue, qrPayload: qrPayloadValue });
  } catch (err) {
    const msg = err instanceof QrParseError ? err.message : 'Unrecognised ticket code.';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
  const { ticketId } = qr;

  // Load scanner's stationId + role from their user profile
  let scannerStationId: string | null = null;
  let scannerRole = 'station_staff';
  try {
    const scannerSnap = await db.collection('users').doc(scannerUid).get();
    if (scannerSnap.exists) {
      const scannerData = scannerSnap.data();
      scannerStationId = scannerData?.stationId || scannerData?.managedStationId || null;
      scannerRole = scannerData?.role || 'station_staff';
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error';
    logger.warn('validate-ticket: could not load scanner profile', { extra: { err: message } });
  }

  const ticketRef = db.collection('bus').doc(ticketId);

  try {
    const result: TxResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ticketRef);

      if (!snap.exists) {
        return { ok: false, status: 404, error: 'Ticket not found. This may be a counterfeit.' };
      }

      const data = snap.data() as Omit<TicketData, 'id'>;
      const ticket: TicketData = { id: snap.id, ...data };

      // Station-locked validation: prevent cross-station fraud
      // Only enforce when both the ticket and scanner have a stationId set
      const ticketStation = ticket.stationId || qr.stationId;
      if (ticketStation && scannerStationId && ticketStation !== scannerStationId) {
        return {
          ok: false,
          status: 403,
          error: `Wrong station. This ticket is for station ${ticketStation}.`,
          ticket,
        };
      }

      // Departure match: the ticket must belong to the trip being boarded.
      const expectedTrip = body.tripId || null;
      const ticketTrip = ticket.tripId || qr.tripId;
      if (expectedTrip && ticketTrip && expectedTrip !== ticketTrip) {
        return {
          ok: false,
          status: 400,
          error: `Wrong trip. This ticket is for trip ${ticketTrip}.`,
          ticket,
        };
      }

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
      mirrorActivityLog({
        actorId: scannerUid,
        actorRole: scannerRole,
        action: 'ticket_verify_rejected',
        entityId: ticketId,
        agencyId: (result.ticket?.agencyId as string) || null,
        before: null,
        after: { error: result.error, stationId: scannerStationId },
        ip,
      });
      return NextResponse.json(
        { success: false, error: result.error, ticket: result.ticket ?? null },
        { status: result.status }
      );
    }

    const { ticket } = result;
    const agencyId  = ticket.agencyId || '';
    const stationId = ticket.stationId || qr.stationId || '';

    // Write audit log outside the transaction (non-blocking)
    db.collection('audits').add({
      action: 'ticket_validated',
      ticketId,
      agencyId,
      stationId,
      tripId:       ticket.tripId || '',
      userId:       scannerUid,
      customerName: ticket.customerName || '',
      timestamp:    FieldValue.serverTimestamp(),
    }).catch((e: Error) => logger.warn('validate-ticket: audit write failed', { extra: { err: e.message } }));

    mirrorActivityLog({
      actorId: scannerUid,
      actorRole: scannerRole,
      action: 'ticket_verified',
      entityId: ticketId,
      agencyId: agencyId || null,
      before: { checkedIn: false },
      after: { checkedIn: true, stationId, tripId: ticket.tripId || null },
      ip,
    });

    logger.info('validate-ticket: success', { userId: scannerUid, extra: { ticketId, agencyId, stationId } });

    return NextResponse.json({ success: true, message: 'Valid — checked in', ticket });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    logger.error('validate-ticket: error', { userId: scannerUid, extra: { err: message, ticketId } });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
