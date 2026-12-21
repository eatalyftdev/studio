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

  // Password policy (matches the Firebase Auth project policy): reject weak
  // passwords HERE with a clean code instead of leaking the raw Firebase
  // PASSWORD_DOES_NOT_MEET_REQUIREMENTS text to the client.
  if (typeof password !== 'string' || password.length < 8) {
    return NextResponse.json(
      { success: false, error: 'WEAK_PASSWORD', message: 'Password must contain at least 8 characters.' },
      { status: 400 }
    );
  }

  // Authorisation: use Firebase Auth custom claims (role) + check agencies collection
  try {
    const callerRecord = await auth.getUser(callerUid);
    const callerRole = (callerRecord.customClaims as any)?.role as string | undefined;
    const isAdmin = callerRole === 'admin' || callerRole === 'super_admin';
    const isAgencyOwner = callerUid === agencyId;

    // Agency managers are stored in agencies/{agencyId} with managerId == callerUid
    let isAgencyManager = false;
    if (!isAdmin && !isAgencyOwner && callerRole === 'agency_manager') {
      const agencySnap = await db.collection('agencies').doc(agencyId).get();
      isAgencyManager = agencySnap.exists && agencySnap.data()?.managerId === callerUid;
    }

    if (!isAdmin && !isAgencyOwner && !isAgencyManager) {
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

    // 2. Write sub_agents/{uid} profile
    await auth.setCustomUserClaims(uid, { role: 'sub_agent' });
    await db.collection('sub_agents').doc(uid).set({
      uid,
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

    // Agency staff share the agency's consolidated agency_wallets/{agencyId}.
    // Never provision a personal wallets/{uid} wallet for agency operations.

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

    // Canonical membership is the authority for new agency staff. The
    // legacy sub_agents record above remains temporarily for older screens.
    await db.collection('agency_memberships').doc(uid).set({
      uid,
      agencyId,
      role: 'terminal_agent',
      branchId: null,
      terminalIds: [stationId],
      status: 'active',
      name,
      email,
      phoneNumber: phoneNumber || '',
      createdByUid: callerUid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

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
    // Never leak raw provider text: map known Auth failures to stable codes.
    const msg = String(err?.message ?? '');
    if (/PASSWORD_DOES_NOT_MEET_REQUIREMENTS|password.*(8|requirement)/i.test(msg)) {
      return NextResponse.json({ success: false, error: 'WEAK_PASSWORD', message: 'Password must contain at least 8 characters.' }, { status: 400 });
    }
    if (/email-already-exists|EMAIL_EXISTS|email.*already/i.test(msg)) {
      return NextResponse.json({ success: false, error: 'EMAIL_IN_USE', message: 'This email is already registered.' }, { status: 409 });
    }
    if (/invalid-email|INVALID_EMAIL/i.test(msg)) {
      return NextResponse.json({ success: false, error: 'INVALID_EMAIL', message: 'This email address is invalid.' }, { status: 400 });
    }
    return NextResponse.json({ success: false, error: 'CREATE_FAILED' }, { status: 500 });
  }
}
