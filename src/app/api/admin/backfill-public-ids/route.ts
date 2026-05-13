import { NextResponse, type NextRequest } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { reservePublicIds } from '@/lib/public-id';
import { PUBLIC_ID_PREFIXES, type PublicIdEntity } from '@/lib/public-id-prefixes';

const ENTITY_COLLECTIONS: Record<PublicIdEntity, string> = {
  user: 'users',
  driver: 'drivers',
  agent: 'agents',
  handyman: 'handymen',
  nanny: 'nannies',
  vendor: 'vendors',
  hotel: 'hotels',
  agency: 'agencies',
  influencer: 'influencers',
  admin: 'admins',
  station: 'stations',
  creator: 'creators',
  ride: 'rides',
  parcel: 'parcels',
  food_order: 'food_orders',
  handyman_job: 'handyman_jobs',
  nanny_job: 'nanny_jobs',
  bus_ticket: 'bus_tickets',
  hotel_booking: 'hotel_bookings',
  payment_request: 'payment_requests',
  transaction: 'transactions',
  wallet: 'wallets',
};

const MAX_BATCH = 500;

export const POST = withAuth(
  async (req: NextRequest) => {
    let body: { entity?: PublicIdEntity; limit?: number; dryRun?: boolean } = {};
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
    }

    const { entity, limit = 100, dryRun = false } = body;
    if (!entity || !(entity in PUBLIC_ID_PREFIXES)) {
      return NextResponse.json({ error: 'INVALID_ENTITY', allowed: Object.keys(PUBLIC_ID_PREFIXES) }, { status: 400 });
    }
    const cap = Math.min(Math.max(1, Number(limit) || 100), MAX_BATCH);

    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

    const collectionName = ENTITY_COLLECTIONS[entity];
    const snap = await db.collection(collectionName).limit(cap * 4).get();
    const missing = snap.docs.filter((d) => {
      const data = d.data();
      return !data?.publicId && d.id !== '_init';
    }).slice(0, cap);

    if (missing.length === 0) {
      return NextResponse.json({ success: true, entity, scanned: snap.size, updated: 0, message: 'No documents need backfill.' });
    }

    if (dryRun) {
      return NextResponse.json({ success: true, entity, scanned: snap.size, wouldUpdate: missing.length, dryRun: true });
    }

    const ids = await reservePublicIds(entity, missing.length);
    if (ids.length !== missing.length) {
      return NextResponse.json({ error: 'RESERVE_FAILED', requested: missing.length, got: ids.length }, { status: 500 });
    }

    const batch = db.batch();
    missing.forEach((doc, i) => {
      batch.update(doc.ref, { publicId: ids[i] });
    });
    await batch.commit();

    return NextResponse.json({
      success: true,
      entity,
      scanned: snap.size,
      updated: missing.length,
      sample: { firstId: ids[0], lastId: ids[ids.length - 1] },
    });
  },
  { requireRole: 'admin' }
);
