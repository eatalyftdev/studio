export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { logger } from '@/lib/server-logger';
import { sendEmail } from '@/lib/mail/mailgun';
import { templates } from '@/lib/mail/templates';
import { sendToMultipleTokens, extractTokens } from '@/ai/notifications';

export const dynamic = 'force-dynamic';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export async function POST(req: NextRequest) {
    const secret = req.headers.get('x-internal-secret');
    if (!secret || secret !== process.env.WEBSOCKET_SECRET) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDb();
    const now = Date.now();
    const cutoff = new Date(now - SIX_HOURS_MS);

    try {
        const tripsSnap = await db.collection('trips')
            .where('status', '==', 'in_progress')
            .where('inProgressAt', '<=', cutoff)
            .get();

        if (tripsSnap.empty) {
            return NextResponse.json({ completed: 0 });
        }

        let completed = 0;
        const batch = db.batch();

        for (const tripDoc of tripsSnap.docs) {
            const trip = tripDoc.data();
            batch.update(tripDoc.ref, {
                status: 'completed',
                completedAt: FieldValue.serverTimestamp(),
                autoCompleted: true,
                updatedAt: FieldValue.serverTimestamp(),
            });
            completed++;

            // Send emails to passengers
            try {
                const bookingsSnap = await db.collection('bus')
                    .where('tripId', '==', tripDoc.id)
                    .where('status', '!=', 'cancelled')
                    .get();

                if (!bookingsSnap.empty) {
                    const userIds = [...new Set(bookingsSnap.docs.map(d => d.data().userId).filter(Boolean))];
                    const allTokens: string[] = [];

                    await Promise.all(userIds.map(async (uid: string) => {
                        try {
                            const uSnap = await db.collection('users').doc(uid).get();
                            if (uSnap.exists) {
                                const ud = uSnap.data()!;
                                const tokens = extractTokens(ud);
                                allTokens.push(...tokens);
                                if (ud.email) {
                                    sendEmail({
                                        to: ud.email,
                                        subject: `✅ Trip Completed — ${trip.origin || ''} → ${trip.destination || ''}`,
                                        html: templates.tripCompleted({
                                            name: ud.displayName || ud.name || 'Passenger',
                                            origin: trip.origin || 'Origin',
                                            destination: trip.destination || 'Destination',
                                            tripId: tripDoc.id,
                                            stationName: trip.stationName || '',
                                        }),
                                        templateName: 'trip_completed',
                                        metadata: { tripId: tripDoc.id, type: 'auto_completion' },
                                    }).catch((e: Error) => logger.warn('auto-complete: email failed', { extra: { err: e.message } }));
                                }
                            }
                        } catch { /* non-fatal */ }
                    }));

                    if (allTokens.length > 0) {
                        sendToMultipleTokens({
                            tokens: allTokens,
                            title: 'Trip Completed',
                            body: `Your trip ${trip.origin} → ${trip.destination} has arrived.`,
                            data: { tripId: tripDoc.id, type: 'trip_completed' },
                        }).catch((e: Error) => logger.warn('auto-complete: fcm failed', { extra: { err: e.message } }));
                    }
                }
            } catch { /* non-fatal */ }
        }

        await batch.commit();
        logger.info('auto-complete: batch done', { extra: { completed } });
        return NextResponse.json({ completed });
    } catch (error) {
        logger.error('auto-complete: error', { extra: { err: (error as Error).message } });
        return NextResponse.json({ error: (error as Error).message }, { status: 500 });
    }
}
