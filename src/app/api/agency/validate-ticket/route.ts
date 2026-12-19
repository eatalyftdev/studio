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
import { decideTicketValidation, type TicketRecord } from '@/lib/tickets/validate';
import { resolveAgencyScope } from '@/lib/bus/agency-scope';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  ticketId: z.string().trim().max(128).optional(),
  qrPayload: z.string().trim().max(4096).optional(),
  /** Expected trip id (from the departure being boarded) — must match the ticket. */
  tripId: z.string().trim().max(128).optional(),
}).refine((v) => v.ticketId || v.qrPayload, { message: 'ticketId or qrPayload is required' });

type ScannerInfo = {
  stationId: string | null;
  role: string;
  agencyIds: string[] | 'all';
};

/** Fire-and-forget mirror into Firestore `audits` (primary trail, immutable). */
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
      const db = getDb();
      if (!db) return;
      await db.collection('activity_logs').add({
        actor_id: entry.actorId,
        actor_role: entry.actorRole,
        action: entry.action,
        entity_type: 'ticket',
        entity_id: entry.entityId,
        agency_id: entry.agencyId,
        before: entry.before,
        after: entry.after,
        ip: entry.ip,
        created_at: FieldValue.serverTimestamp(),
      });
    } catch {
      // Non-blocking: Firestore `audits` remains the primary trail.
    }
  })();
}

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

  let qr;
  try {
    qr = parseQrPayload({ ticketId: ticketIdValue, qrPayload: qrPayloadValue });
  } catch (err) {
    const msg = err instanceof QrParseError ? err.message : 'Unrecognised ticket code.';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
  const { ticketId } = qr;

  const scanner: ScannerInfo = { stationId: null, role: 'station_staff', agencyIds: [] };
  try {
    const scannerSnap = await db.collection('users').doc(scannerUid).get();
    if (scannerSnap.exists) {
      const scannerData = scannerSnap.data();
      scanner.stationId = scannerData?.stationId || scannerData?.managedStationId || null;
      scanner.role = scannerData?.role || 'station_staff';
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error';
    logger.warn('validate-ticket: could not load scanner profile', { extra: { err: message } });
  }
  try {
    const scope = await resolveAgencyScope(scannerUid);
    scanner.agencyIds = scope.agencyIds;
    if (!scanner.role || scanner.role === 'station_staff') scanner.role = scope.role || scanner.role;
  } catch { /* scope stays empty → agency-scoped tickets are rejected */ }

  const ticketRef = db.collection('bus').doc(ticketId);

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ticketRef);
      if (!snap.exists) return { found: false as const };

      const data = snap.data() as Omit<TicketRecord, 'id'>;
      const ticket: TicketRecord = { id: snap.id, ...data };
      const decision = decideTicketValidation(ticket, {
        agencyIds: scanner.agencyIds,
        stationId: scanner.stationId,
        role: scanner.role,
        expectedTripId: body.tripId || qr.tripId || null,
      });

      if (decision.ok) {
        tx.update(ticketRef, {
          checkedIn: true,
          checkedInAt: FieldValue.serverTimestamp(),
          checkedInBy: scannerUid,
        });
      }
      return { found: true as const, decision, ticket };
    });

    if (!result.found) {
      mirrorActivityLog({
        actorId: scannerUid,
        actorRole: scanner.role,
        action: 'ticket_verify_rejected',
        entityId: ticketId,
        agencyId: null,
        before: null,
        after: { code: 'NOT_FOUND', stationId: scanner.stationId },
        ip,
      });
      return NextResponse.json(
        { success: false, code: 'NOT_FOUND', error: 'Ticket not found. This may be a counterfeit.' },
        { status: 404 },
      );
    }

    const { decision, ticket } = result;
    const agencyId = (ticket.agencyId as string) || '';
    const stationId = (ticket.stationId as string) || qr.stationId || '';

    if (!decision.ok) {
      mirrorActivityLog({
        actorId: scannerUid,
        actorRole: scanner.role,
        action: 'ticket_verify_rejected',
        entityId: ticketId,
        agencyId: agencyId || null,
        before: null,
        after: { code: decision.code, stationId: scanner.stationId, tripId: ticket.tripId || null },
        ip,
      });
      return NextResponse.json(
        { success: false, code: decision.code, error: decision.message },
        { status: decision.status },
      );
    }

    const { passenger } = decision;

    db.collection('audits').add({
      action: 'ticket_validated',
      ticketId,
      agencyId,
      stationId,
      tripId: ticket.tripId || '',
      userId: scannerUid,
      customerName: passenger.name || '',
      timestamp: FieldValue.serverTimestamp(),
    }).catch((e: Error) => logger.warn('validate-ticket: audit write failed', { extra: { err: e.message } }));

    mirrorActivityLog({
      actorId: scannerUid,
      actorRole: scanner.role,
      action: 'ticket_verified',
      entityId: ticketId,
      agencyId: agencyId || null,
      before: { checkedIn: false },
      after: { checkedIn: true, stationId, tripId: ticket.tripId || null },
      ip,
    });

    logger.info('validate-ticket: success', { userId: scannerUid, extra: { ticketId, agencyId, stationId } });

    return NextResponse.json({
      success: true,
      message: 'Valid — checked in',
      ticket: {
        id: ticket.id,
        agencyId,
        stationId,
        tripId: ticket.tripId || null,
        seatNumber: passenger.seat,
        customerName: passenger.name,
        from: passenger.origin,
        to: passenger.destination,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    logger.error('validate-ticket: error', { userId: scannerUid, extra: { err: message, ticketId } });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
