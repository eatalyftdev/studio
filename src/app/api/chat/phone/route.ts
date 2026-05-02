import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/chat/phone?chatId=<chatId>
 *
 * Securely returns the counterpart's phone number for a booking chat.
 * Rules:
 *  - Caller must be authenticated
 *  - Caller must be a participant of the chat
 *  - Booking linked to the chat must be active (accepted | ongoing | matched | in_progress)
 *  - Phone is NEVER stored on the chat doc; it is fetched from the provider's profile at call-time
 */

const ACTIVE_STATUSES = new Set(['accepted', 'ongoing', 'matched', 'in_progress', 'active', 'assigned']);

const PROVIDER_COLLECTIONS = ['drivers', 'agents', 'handymen', 'nannies', 'vendors'] as const;
const USER_COLLECTIONS = ['users'] as const;

async function getPhoneForUid(db: FirebaseFirestore.Firestore, uid: string): Promise<string | null> {
  const allCollections = [...PROVIDER_COLLECTIONS, ...USER_COLLECTIONS];
  for (const col of allCollections) {
    try {
      const snap = await db.collection(col).doc(uid).get();
      if (snap.exists) {
        const data = snap.data()!;
        const phone = data.phone || data.phoneNumber || data.contactPhone || null;
        if (phone) return String(phone).trim();
      }
    } catch {
      // try next
    }
  }
  return null;
}

async function getBookingStatus(
  db: FirebaseFirestore.Firestore,
  chatData: Record<string, any>
): Promise<string | null> {
  const missionMap: Array<[string, string]> = [
    ['rideId', 'rides'],
    ['parcelId', 'parcels'],
    ['foodOrderId', 'food_orders'],
    ['handymanJobId', 'handyman_jobs'],
    ['nannyJobId', 'nanny_jobs'],
  ];

  for (const [field, collection] of missionMap) {
    const missionId = chatData[field];
    if (missionId) {
      try {
        const snap = await db.collection(collection).doc(missionId).get();
        if (snap.exists) {
          return snap.data()?.status ?? null;
        }
      } catch {
        // continue
      }
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const callerUid = authResult.decoded.uid;

  const { searchParams } = new URL(request.url);
  const chatId = searchParams.get('chatId');

  if (!chatId) {
    return NextResponse.json({ error: 'MISSING_CHAT_ID', message: 'chatId is required.' }, { status: 400 });
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });
  }

  try {
    const chatSnap = await db.collection('chats').doc(chatId).get();
    if (!chatSnap.exists) {
      return NextResponse.json({ error: 'CHAT_NOT_FOUND' }, { status: 404 });
    }

    const chatData = chatSnap.data()!;
    const participants: string[] = chatData.participants || [];

    if (!participants.includes(callerUid)) {
      logger.warn('[Chat/Phone] Unauthorized access attempt', {
        route: '/api/chat/phone',
        extra: { callerUid, chatId },
      });
      return NextResponse.json({ error: 'FORBIDDEN', message: 'You are not a participant of this chat.' }, { status: 403 });
    }

    // Identify counterpart
    const counterpartUid = participants.find(uid => uid !== callerUid);
    if (!counterpartUid) {
      return NextResponse.json({ error: 'NO_COUNTERPART' }, { status: 404 });
    }

    // Check booking is active
    const bookingStatus = await getBookingStatus(db, chatData);
    if (bookingStatus && !ACTIVE_STATUSES.has(bookingStatus)) {
      return NextResponse.json(
        { error: 'BOOKING_INACTIVE', message: 'Call is only available during an active booking.' },
        { status: 403 }
      );
    }

    // Fetch counterpart phone
    const phone = await getPhoneForUid(db, counterpartUid);
    if (!phone) {
      return NextResponse.json({ error: 'PHONE_NOT_FOUND', message: 'Phone number not available.' }, { status: 404 });
    }

    return NextResponse.json({ phone });
  } catch (error) {
    logger.error('[Chat/Phone] Lookup failed', {
      route: '/api/chat/phone',
      extra: { error: (error as Error).message },
    });
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
