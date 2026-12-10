export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { sendToMultipleTokens, extractTokens } from '@/ai/notifications';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';
import { notifyUser, NotificationEvent } from '@/lib/notifications';
import { runInBackground } from '@/lib/background';
import { maskEmail } from '@/lib/log-redact';

export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = ['boarding', 'in_progress', 'delayed', 'cancelled', 'completed'] as const;
type TripStatus = typeof ALLOWED_STATUSES[number];

const STATUS_LABELS: Record<TripStatus, { title: string; body: (stationName: string) => string }> = {
    boarding:    { title: 'Boarding Started 🚌', body: (s) => `Boarding has started at ${s || 'your station'}. Please proceed to the gate.` },
    in_progress: { title: 'Trip Departed 🛣️',   body: (s) => `Your trip from ${s || 'the station'} has now departed.` },
    delayed:     { title: 'Trip Delayed ⚠️',    body: (s) => `Your trip from ${s || 'the station'} has been delayed. Please stand by.` },
    cancelled:   { title: 'Trip Cancelled ❌',   body: (s) => `Your trip from ${s || 'the station'} has been cancelled. Contact your agency for a refund.` },
    completed:   { title: 'Trip Completed ✅',   body: (s) => `Your trip from ${s || 'the station'} has been completed. Thank you for travelling with EataLyft.` },
};

const WS_EVENT_TYPES: Record<TripStatus, string> = {
    boarding:    'BOARDING_STARTED',
    in_progress: 'TRIP_STARTED',
    delayed:     'TRIP_DELAYED',
    cancelled:   'TRIP_CANCELLED',
    completed:   'TRIP_COMPLETED',
};

/**
 * POST /api/trips/update-status
 *
 * Updates a trip's operational status and notifies all booked passengers
 * via WebSocket (trip room broadcast) and FCM push notifications.
 *
 * Body: { tripId, status, stationId? }
 * Auth: agency_manager or sub_agent
 */
export async function POST(request: NextRequest) {
    const tokenResult = await verifyToken(request);
    if ('error' in tokenResult) return tokenResult.error;

    const callerUid = tokenResult.decoded.uid;

    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

    let body: { tripId?: string; status?: string; stationId?: string };
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
    }

    const { tripId, status, stationId } = body;

    if (!tripId) return NextResponse.json({ success: false, error: 'tripId is required' }, { status: 400 });
    if (!status || !ALLOWED_STATUSES.includes(status as TripStatus)) {
        return NextResponse.json({
            success: false,
            error: `status must be one of: ${ALLOWED_STATUSES.join(', ')}`
        }, { status: 400 });
    }

    const tripStatus = status as TripStatus;

    try {
        // Fetch trip to get stationName and verify caller's authority
        const tripSnap = await db.collection('trips').doc(tripId).get();
        if (!tripSnap.exists) {
            return NextResponse.json({ success: false, error: 'Trip not found' }, { status: 404 });
        }
        const trip = tripSnap.data()!;
        const stationName: string = trip.stationName || '';

        // Build status-specific extra fields
        const extraFields: Record<string, unknown> = {};
        if (tripStatus === 'in_progress') extraFields.inProgressAt = FieldValue.serverTimestamp();
        if (tripStatus === 'completed')   extraFields.completedAt  = FieldValue.serverTimestamp();
        if (tripStatus === 'cancelled')   extraFields.cancelledAt  = FieldValue.serverTimestamp();

        // Update trip status in Firestore
        await db.collection('trips').doc(tripId).update({
            status: tripStatus,
            [`statusHistory.${tripStatus}`]: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            updatedBy: callerUid,
            ...extraFields,
        });

        // Broadcast via WebSocket engine
        const wsSecret = process.env.WEBSOCKET_SECRET;
        const wsUrl    = process.env.WEBSOCKET_URL || 'http://localhost:3001';
        const wsLabel  = STATUS_LABELS[tripStatus];
        if (wsSecret) {
            fetch(`${wsUrl}/internal/emit`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-ws-secret': wsSecret,
                },
                body: JSON.stringify({
                    event: 'trip_update',
                    room: `trip_${tripId}`,
                    data: {
                        type:        WS_EVENT_TYPES[tripStatus],
                        tripId,
                        stationId:   stationId || trip.stationId || '',
                        stationName,
                        message:     wsLabel.body(stationName),
                        timestamp:   Date.now(),
                    },
                }),
            }).catch((e: Error) => logger.warn('update-status: ws emit failed', { extra: { err: e.message } }));
        }

        // Fetch all booked passengers for FCM push notifications & cascade ticket status
        const bookingsSnap = await db.collection('bus')
            .where('tripId', '==', tripId)
            .where('status', '!=', 'cancelled')
            .get();

        if ((tripStatus === 'cancelled' || tripStatus === 'completed') && !bookingsSnap.empty) {
            const batch = db.batch();
            bookingsSnap.docs.forEach((bDoc) => {
                batch.update(bDoc.ref, {
                    status: tripStatus,
                    tripStatus,
                    updatedAt: FieldValue.serverTimestamp(),
                });
            });
            await batch.commit().catch(() => {});
        }

        if (!bookingsSnap.empty) {
            const userIds = [...new Set(bookingsSnap.docs.map(d => d.data().userId).filter(Boolean))];
            const allTokens: string[] = [];
            const userEmails: { email: string; name: string }[] = [];

            await Promise.all(userIds.map(async (uid: string) => {
                try {
                    const uSnap = await db.collection('users').doc(uid).get();
                    if (uSnap.exists) {
                        const ud = uSnap.data()!;
                        const tokens = extractTokens(ud);
                        allTokens.push(...tokens);
                        if (ud.email) userEmails.push({ email: ud.email, name: ud.displayName || ud.name || 'Passenger' });
                    }
                } catch { /* non-fatal */ }
            }));

            /* All passenger notifications run after the response. */
            runInBackground(async () => {
              if (allTokens.length > 0) {
                  await sendToMultipleTokens({
                      tokens: allTokens,
                      title:  wsLabel.title,
                      body:   wsLabel.body(stationName),
                      data: {
                          tripId,
                          stationId:   stationId || trip.stationId || '',
                          stationName,
                          type:        WS_EVENT_TYPES[tripStatus],
                      },
                  }).catch((e: Error) => logger.warn('update-status: fcm push failed', { extra: { err: e.message } }));
              }

              // Send completion email to all passengers
              if (tripStatus === 'completed' && userEmails.length > 0) {
                  const emailSubject = `✅ Trip Completed — ${trip.origin || ''} → ${trip.destination || ''}`;
                  await Promise.all(userEmails.map(({ email, name }) =>
                      sendEmail({
                          to: email,
                          subject: emailSubject,
                          html: templates.tripCompleted({
                              name,
                              origin: trip.origin || 'Origin',
                              destination: trip.destination || 'Destination',
                              tripId,
                              stationName: stationName || trip.stationName || '',
                          }),
                          templateName: 'trip_completed',
                          metadata: { tripId, type: 'trip_completion' },
                      }).catch((e: Error) => logger.warn('update-status: completion email failed', { extra: { err: e.message, email: maskEmail(email) } })),
                  ));
              }

              // Send cancellation email to all passengers
              if (tripStatus === 'cancelled' && userEmails.length > 0) {
                  const emailSubject = `❌ Trip Cancelled — ${trip.origin || ''} → ${trip.destination || ''}`;
                  await Promise.all(userEmails.map(({ email, name }) =>
                      sendEmail({
                          to: email,
                          subject: emailSubject,
                          html: templates.tripCancelled({
                              name,
                              origin: trip.origin || 'Origin',
                              destination: trip.destination || 'Destination',
                              tripId,
                              stationName: stationName || trip.stationName || '',
                          }),
                          templateName: 'trip_cancelled',
                          metadata: { tripId, type: 'trip_cancellation' },
                      }).catch((e: Error) => logger.warn('update-status: cancellation email failed', { extra: { err: e.message, email: maskEmail(email) } })),
                  ));
              }

              /* WhatsApp notifications to all passengers */
              await Promise.all(userIds.map(async (uid) => {
                try {
                  const { fetchUserForNotification } = await import('@/lib/notifications');
                  const u = await fetchUserForNotification(uid);
                  if (u) {
                    await notifyUser(u, ['whatsapp'], NotificationEvent.TRIP_STATUS_UPDATE, {
                      status: STATUS_LABELS[tripStatus].title,
                      detail: STATUS_LABELS[tripStatus].body(stationName),
                    });
                  }
                } catch { /* non-fatal */ }
              }));
            }, 'trips/update-status:notify');
        }

        logger.info('update-status: success', { userId: callerUid, extra: { tripId, status: tripStatus } });
        return NextResponse.json({ success: true, tripId, status: tripStatus, stationName });

    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        logger.error('update-status: error', { userId: callerUid, extra: { err: message, tripId } });
        return NextResponse.json({ success: false, error: message }, { status: 500 });
    }
}
