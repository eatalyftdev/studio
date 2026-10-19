export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { logger } from '@/lib/server-logger';
import { triggerBusTicketReminder, type BusTicketLifecyclePayload } from '@/lib/mail/triggers';
import { reminderEligibility, reminderWindowMs } from '@/lib/mail/reminder-schedule';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * GET|POST /api/cron/bus-reminders — daily departure reminders.
 *
 * Vercel Hobby crons run at most once a day, so this scans trips departing in
 * the next 24–36h and sends each paid ticket's reminder ONCE (stored
 * `reminderSentAt` on the ticket). Cancelled/refunded/unpaid tickets and trips
 * outside the window are skipped; a failed send leaves the flag unset so the
 * next run retries.
 *
 * Auth: `CRON_SECRET` (Vercel injects `Authorization: Bearer <CRON_SECRET>`).
 * If the secret is not configured the route fails loudly (503) instead of
 * silently never sending.
 */
function authorised(request: NextRequest): { ok: true } | { ok: false; status: number; error: string } {
  const allowed = [(process.env.CRON_SECRET || '').trim()].filter(Boolean);
  if (allowed.length === 0) return { ok: false, status: 503, error: 'CRON_SECRET_NOT_CONFIGURED' };
  const presented = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!allowed.includes(presented)) return { ok: false, status: 401, error: 'UNAUTHORIZED' };
  return { ok: true };
}

function toDate(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  const maybe = v as { toDate?: () => Date };
  if (typeof maybe.toDate === 'function') {
    try { return maybe.toDate(); } catch { /* fall through */ }
  }
  const parsed = new Date(v as string | number);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

async function handle(request: NextRequest): Promise<NextResponse> {
  const auth = authorised(request);
  if (!auth.ok) {
    logger.warn('bus-reminders: rejected', { extra: { error: auth.error } });
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const now = Date.now();
  const { fromMs, toMs } = reminderWindowMs(now);
  const counts = { trips: 0, scanned: 0, sent: 0, skipped: 0, failed: 0 };

  try {
    const trips = await db
      .collection('trips')
      .where('departureAt', '>=', Timestamp.fromDate(new Date(fromMs)))
      .where('departureAt', '<=', Timestamp.fromDate(new Date(toMs)))
      .limit(200)
      .get();

    for (const tripSnap of trips.docs) {
      const trip = tripSnap.data() as Record<string, unknown>;
      const departure = toDate(trip.departureAt);
      if (!departure) continue;
      counts.trips += 1;

      const tickets = await db
        .collection('bus')
        .where('tripId', '==', tripSnap.id)
        .limit(500)
        .get();

      for (const ticketSnap of tickets.docs) {
        counts.scanned += 1;
        const t = ticketSnap.data() as Record<string, unknown>;
        const decision = reminderEligibility(
          {
            status: str(t.status) || null,
            bookingStatus: str(t.bookingStatus) || null,
            paymentStatus: str(t.paymentStatus) || null,
            reminderSentAt: t.reminderSentAt,
          },
          departure.getTime(),
          now,
        );
        if (!decision.send) {
          counts.skipped += 1;
          continue;
        }

        let recipientEmail = str(t.customerEmail) || str(t.email);
        if (!recipientEmail && typeof t.userId === 'string' && t.userId) {
          try {
            const userSnap = await db.collection('users').doc(t.userId).get();
            recipientEmail = str(userSnap.data()?.email);
          } catch { /* no email → skip */ }
        }
        if (!recipientEmail) {
          counts.skipped += 1;
          continue;
        }

        const payload: BusTicketLifecyclePayload = {
          recipientEmail,
          status: 'confirmed',
          userName: str(t.customerName) || 'Passenger',
          bookingId: ticketSnap.id,
          referenceCode: str(t.ticketCode) || ticketSnap.id,
          busCompany: str(t.agencyName) || str(trip.agencyName) || 'Eatalyft Bus',
          pickupLocation: str(t.from) || str(trip.origin),
          dropoffLocation: str(t.to) || str(trip.destination),
          departureDateTime: departure.toISOString(),
          seatNumber: str(t.seatNumber) || '—',
          totalAmount: Number(t.totalCharge ?? t.price ?? 0),
          paymentMethod: str(t.paymentMethod) || 'cash',
          boardingPoint: str(t.stationName) || undefined,
          busId: str(t.busNumber) || str(trip.busNumber) || undefined,
          locale: 'en',
        };

        try {
          const result = await triggerBusTicketReminder(payload);
          if (result.success) {
            await ticketSnap.ref.update({ reminderSentAt: FieldValue.serverTimestamp() });
            counts.sent += 1;
          } else {
            counts.failed += 1;
            logger.warn('bus-reminders: send skipped/failed', {
              extra: { ticketId: ticketSnap.id, error: result.error },
            });
          }
        } catch (err) {
          counts.failed += 1;
          logger.error('bus-reminders: send threw', {
            extra: { ticketId: ticketSnap.id, err: (err as Error)?.message },
          });
        }
      }
    }

    logger.info('bus-reminders: done', { extra: counts });
    return NextResponse.json({ success: true, ...counts });
  } catch (err) {
    logger.error('bus-reminders: failed', { extra: { err: (err as Error)?.message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
