/**
 * GET  /api/bus/ratings?agencyId=… | ?tripId=… — public ratings + average score.
 * POST /api/bus/ratings { bookingId, tripId, rating, comment?, tags? } — rate a
 *   COMPLETED bus booking you own. One rating per booking (doc id = bookingId),
 *   then recomputes trip + agency aggregate ratings.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PostSchema = z.object({
  bookingId: z.string().min(1).max(128),
  tripId: z.string().min(1).max(128),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
});

interface RatingDoc {
  bookingId: string;
  tripId: string;
  agencyId: string;
  userId: string;
  rating: number;
  comment: string;
  tags: string[];
  createdAt: string;
}

interface TripDoc {
  status?: string;
  agencyId?: string;
  origin?: string;
  destination?: string;
}

function average(ratings: number[]): number {
  if (ratings.length === 0) return 0;
  const sum = ratings.reduce((s, r) => s + r, 0);
  return Math.round((sum / ratings.length) * 100) / 100;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const { searchParams } = new URL(request.url);
  const agencyId = searchParams.get('agencyId')?.trim() || '';
  const tripId = searchParams.get('tripId')?.trim() || '';

  if (!agencyId && !tripId) {
    return NextResponse.json({ error: 'AGENCY_OR_TRIP_REQUIRED' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  try {
    const snap = tripId
      ? await db.collection('bus_ratings').where('tripId', '==', tripId).limit(500).get()
      : await db.collection('bus_ratings').where('agencyId', '==', agencyId).limit(500).get();

    const ratings = snap.docs
      .map((d) => {
        const data = d.data() as Partial<RatingDoc>;
        return {
          id: d.id,
          bookingId: String(data.bookingId ?? d.id),
          tripId: String(data.tripId ?? ''),
          agencyId: String(data.agencyId ?? ''),
          userId: (() => {
            const uid = String(data.userId ?? '');
            return uid.length > 4 ? `${uid.slice(0, 4)}•••` : uid;
          })(),
          rating: Number(data.rating ?? 0),
          comment: String(data.comment ?? ''),
          tags: Array.isArray(data.tags) ? data.tags : [],
          createdAt: String(data.createdAt ?? ''),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const numbers = ratings.map((r) => r.rating).filter((n) => n >= 1 && n <= 5);
    const breakdown: Record<string, number> = { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };
    for (const n of numbers) breakdown[String(n)] = (breakdown[String(n)] ?? 0) + 1;

    return NextResponse.json({
      agencyId: agencyId || undefined,
      tripId: tripId || undefined,
      averageRating: average(numbers),
      ratingCount: numbers.length,
      breakdown,
      ratings,
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'RATINGS_FETCH_FAILED', message: (err as Error).message },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/bus/ratings', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = PostSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'INVALID_BODY', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { bookingId, tripId, rating, comment, tags } = parsed.data;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  try {
    const bookingSnap = await db.collection('bus').doc(bookingId).get();
    if (!bookingSnap.exists) {
      return NextResponse.json({ error: 'BOOKING_NOT_FOUND' }, { status: 404 });
    }
    const booking = bookingSnap.data() as {
      userId?: string;
      bookedBy?: string;
      tripId?: string;
      agencyId?: string;
      status?: string;
      tripStatus?: string;
      bookingStatus?: string;
    };

    // Ownership: the rating must come from the account that owns the ticket.
    const ownerUid = String(booking.userId || booking.bookedBy || '');
    if (!ownerUid || ownerUid !== uid) {
      return NextResponse.json({ error: 'NOT_BOOKING_OWNER' }, { status: 403 });
    }
    if (booking.tripId && booking.tripId !== tripId) {
      return NextResponse.json({ error: 'TRIP_MISMATCH' }, { status: 400 });
    }

    const bookingStatus = String(booking.status || booking.bookingStatus || '');
    if (bookingStatus === 'cancelled' || booking.tripStatus === 'cancelled') {
      return NextResponse.json({ error: 'BOOKING_NOT_COMPLETED' }, { status: 422 });
    }

    let tripData: TripDoc | null = null;
    if (bookingStatus !== 'completed' && booking.tripStatus !== 'completed') {
      const tripSnap = await db.collection('trips').doc(tripId).get();
      const rawTrip = tripSnap.exists ? (tripSnap.data() as TripDoc | undefined) : undefined;
      tripData = rawTrip ?? null;
      if (String(tripData?.status || '') !== 'completed') {
        return NextResponse.json({ error: 'BOOKING_NOT_COMPLETED' }, { status: 422 });
      }
    }

    const agencyId = String(booking.agencyId || tripData?.agencyId || '');
    const now = new Date().toISOString();

    const ratingRef = db.collection('bus_ratings').doc(bookingId);
    const created = await db.runTransaction(async (tx) => {
      const existing = await tx.get(ratingRef);
      if (existing.exists) return false;
      tx.set(ratingRef, {
        bookingId,
        tripId,
        agencyId,
        userId: uid,
        rating,
        comment: comment ?? '',
        tags: tags ?? [],
        createdAt: now,
        updatedAt: now,
      });
      return true;
    });

    if (!created) {
      return NextResponse.json({ error: 'ALREADY_RATED' }, { status: 409 });
    }

    // Recompute trip + agency aggregate ratings (best-effort, bounded).
    const aggregates: { trip?: { rating: number; count: number }; agency?: { rating: number; count: number } } = {};
    try {
      const tripRatingsSnap = await db.collection('bus_ratings').where('tripId', '==', tripId).limit(1000).get();
      const tripNumbers = tripRatingsSnap.docs
        .map((d) => Number((d.data() as { rating?: number }).rating ?? 0))
        .filter((n) => n >= 1 && n <= 5);
      const tripAvg = average(tripNumbers);
      aggregates.trip = { rating: tripAvg, count: tripNumbers.length };
      await db.collection('trips').doc(tripId).update({
        rating: tripAvg,
        ratingCount: tripNumbers.length,
        ratingUpdatedAt: now,
      });
    } catch {
      // best-effort aggregate
    }

    if (agencyId) {
      try {
        const agencyRatingsSnap = await db.collection('bus_ratings').where('agencyId', '==', agencyId).limit(1000).get();
        const agencyNumbers = agencyRatingsSnap.docs
          .map((d) => Number((d.data() as { rating?: number }).rating ?? 0))
          .filter((n) => n >= 1 && n <= 5);
        const agencyAvg = average(agencyNumbers);
        aggregates.agency = { rating: agencyAvg, count: agencyNumbers.length };
        const agencySnap = await db.collection('agencies').doc(agencyId).get();
        if (agencySnap.exists) {
          await agencySnap.ref.update({
            rating: agencyAvg,
            ratingCount: agencyNumbers.length,
            ratingUpdatedAt: now,
          });
        }
      } catch {
        // best-effort aggregate
      }
    }

    return NextResponse.json(
      {
        success: true,
        rating: {
          bookingId,
          tripId,
          agencyId,
          userId: uid,
          rating,
          comment: comment ?? '',
          tags: tags ?? [],
          createdAt: now,
        },
        aggregates,
      },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: 'RATING_CREATE_FAILED', message: (err as Error).message },
      { status: 500 },
    );
  }
}
