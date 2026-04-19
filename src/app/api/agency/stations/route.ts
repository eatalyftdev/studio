export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

/**
 * GET  /api/agency/stations?agencyId=xxx
 *   Returns all stations belonging to an agency.
 *
 * POST /api/agency/stations
 *   Body: { agencyId, name, location?, phoneNumber?, managerName? }
 *   Creates a new station under agencies/{agencyId}/stations/.
 */

export async function GET(request: NextRequest) {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const { searchParams } = new URL(request.url);
  const agencyId = searchParams.get('agencyId');

  if (!agencyId) {
    return NextResponse.json({ success: false, error: 'agencyId is required' }, { status: 400 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  try {
    const snap = await db
      .collection('agencies')
      .doc(agencyId)
      .collection('stations')
      .orderBy('createdAt', 'desc')
      .get();

    const stations = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ success: true, stations });
  } catch (err: any) {
    logger.error('stations GET failed', { extra: { err: err.message, agencyId } });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const callerUid = tokenResult.decoded.uid;

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const { agencyId, name, location, phoneNumber, managerName } = body;

  if (!agencyId || !name) {
    return NextResponse.json({ success: false, error: 'agencyId and name are required' }, { status: 400 });
  }

  // Auth: caller must own the agency or be admin
  try {
    const callerSnap = await db.collection('users').doc(callerUid).get();
    const callerData = callerSnap.exists ? callerSnap.data()! : {};
    const role = callerData.role as string | undefined;
    const isAdmin = role === 'admin' || role === 'super_admin' || role === 'superAdmin';
    const isOwner = callerUid === agencyId;
    const isManager =
      role === 'agency_manager' &&
      (callerUid === agencyId || callerData.managedAgencyId === agencyId);

    if (!isAdmin && !isOwner && !isManager) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ success: false, error: 'Authorisation check failed' }, { status: 500 });
  }

  try {
    const stationsRef = db.collection('agencies').doc(agencyId).collection('stations');
    const stationRef = stationsRef.doc();

    await stationRef.set({
      id: stationRef.id,
      agencyId,
      name,
      location: location || '',
      phoneNumber: phoneNumber || '',
      managerName: managerName || '',
      managerIds: [],
      createdAt: FieldValue.serverTimestamp(),
    });

    // Auto-sync: create a matching office hub entry in the agency doc
    const agencyRef = db.collection('agencies').doc(agencyId);
    await agencyRef.update({
      officeHubs: FieldValue.arrayUnion({
        city: name,
        address: location || '',
        phoneNumber: phoneNumber || '',
        managerName: managerName || '',
        stationId: stationRef.id,
        syncedFromStation: true,
      }),
      updatedAt: FieldValue.serverTimestamp(),
    }).catch(() => {
      // If agency doc doesn't have officeHubs field yet, create it
    });

    logger.info('station created', { userId: callerUid, extra: { agencyId, stationId: stationRef.id, name } });

    return NextResponse.json({ success: true, stationId: stationRef.id });
  } catch (err: any) {
    logger.error('stations POST failed', { extra: { err: err.message } });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const callerUid = tokenResult.decoded.uid;

  const { searchParams } = new URL(request.url);
  const agencyId = searchParams.get('agencyId');
  const stationId = searchParams.get('stationId');

  if (!agencyId || !stationId) {
    return NextResponse.json({ success: false, error: 'agencyId and stationId are required' }, { status: 400 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  try {
    await db
      .collection('agencies')
      .doc(agencyId)
      .collection('stations')
      .doc(stationId)
      .delete();

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
