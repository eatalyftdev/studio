export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAuth, getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

/**
 * POST /api/agency/create-sub-manager
 *
 * Creates a Firebase Auth user + Firestore profile for a station sub-manager
 * using the Admin SDK — ensures accounts are always created server-side.
 *
 * Body: { email, password, name, agencyId, stationName, phoneNumber? }
 *
 * Caller must be authenticated as an agency_manager for the given agencyId,
 * OR as a super_admin / admin.
 */
export async function POST(request: NextRequest) {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const callerUid = tokenResult.decoded.uid;

  const db = getDb();
  const auth = getAuth();
  if (!db || !auth) {
    return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const { email, password, name, agencyId, stationName, phoneNumber } = body;

  if (!email || !password || !name || !agencyId || !stationName) {
    return NextResponse.json(
      { success: false, error: 'Missing required fields: email, password, name, agencyId, stationName' },
      { status: 400 }
    );
  }

  // Authorisation: caller must be the agency owner, a sub_agent of that agency, or a platform admin
  try {
    const callerSnap = await db.collection('users').doc(callerUid).get();
    const callerData = callerSnap.exists ? callerSnap.data()! : {};
    const callerRole = callerData.role as string | undefined;
    const isAdmin = callerRole === 'admin' || callerRole === 'super_admin' || callerRole === 'superAdmin';

    // Agency managers are stored with their uid == agencyId OR with role agency_manager + managedAgencyId
    const isAgencyManager =
      callerRole === 'agency_manager' &&
      (callerUid === agencyId || callerData.managedAgencyId === agencyId);

    // Also allow if the caller owns the agency directly (uid == agencyId, legacy pattern)
    const isAgencyOwner = callerUid === agencyId;

    if (!isAdmin && !isAgencyManager && !isAgencyOwner) {
      return NextResponse.json({ success: false, error: 'Forbidden: not authorised for this agency' }, { status: 403 });
    }
  } catch (err: any) {
    logger.error('create-sub-manager: caller check failed', { extra: { err: err.message } });
    return NextResponse.json({ success: false, error: 'Authorisation check failed' }, { status: 500 });
  }

  try {
    // 1. Create Firebase Auth user via Admin SDK (never from the client)
    const userRecord = await auth.createUser({
      email,
      password,
      displayName: name,
    });

    const uid = userRecord.uid;

    // 2. Write /users/{uid} profile
    await db.collection('users').doc(uid).set({
      name,
      email,
      phoneNumber: phoneNumber || '',
      role: 'sub_agent',
      managedAgencyId: agencyId,
      stationName,
      active: true,
      isActive: true,
      createdAt: FieldValue.serverTimestamp(),
    });

    // 3. Create wallet
    await db.collection('wallets').doc(uid).set({
      balance: 0,
      points: 0,
      currency: 'XAF',
      createdAt: FieldValue.serverTimestamp(),
    });

    // 4. Create station entry under agencies/{agencyId}/stations/ (or update if name matches)
    const stationsRef = db.collection('agencies').doc(agencyId).collection('stations');
    const existingQ = await stationsRef.where('name', '==', stationName).limit(1).get();

    let stationId: string;
    if (!existingQ.empty) {
      const existingDoc = existingQ.docs[0];
      stationId = existingDoc.id;
      await existingDoc.ref.update({
        managerIds: FieldValue.arrayUnion(uid),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      const stationRef = stationsRef.doc();
      stationId = stationRef.id;
      await stationRef.set({
        id: stationId,
        name: stationName,
        agencyId,
        managerIds: [uid],
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    // 5. Mark/create an agencyInvites record as accepted (for UI consistency)
    await db.collection('agencyInvites').add({
      agencyId,
      managerName: name,
      email,
      phoneNumber: phoneNumber || '',
      stationName,
      stationId,
      status: 'accepted',
      acceptedByUid: uid,
      createdByUid: callerUid,
      acceptedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    });

    // 6. Audit trail
    await db.collection('audits').add({
      action: 'sub_manager_created',
      agencyId,
      stationId,
      stationName,
      createdByUid: callerUid,
      targetUid: uid,
      email,
      timestamp: FieldValue.serverTimestamp(),
    });

    logger.info('create-sub-manager: success', { userId: callerUid, extra: { uid, agencyId, stationName } });

    return NextResponse.json({ success: true, uid, stationId });
  } catch (err: any) {
    logger.error('create-sub-manager: failed', { userId: callerUid, extra: { err: err.message } });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
