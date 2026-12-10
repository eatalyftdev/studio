import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { nextSequentialId } from '@/lib/firebase/counters';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<NextResponse> {
  const expectedSecret = process.env.ADMIN_BOOTSTRAP_SECRET || process.env.SESSION_JWT_SECRET || '';
  const providedSecret =
    req.headers.get('x-bootstrap-secret') ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
    '';

  if (!expectedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const rawPhone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '') : '';
  const phone = rawPhone ? (rawPhone.startsWith('237') ? `+${rawPhone}` : `+237${rawPhone}`) : '';
  const password = typeof body.password === 'string' && body.password.length >= 8 ? body.password : undefined;
  const fullName = typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : 'EataLyft Super Admin';

  if (!email) {
    return NextResponse.json({ error: 'Provide an email address to bootstrap Super Admin.' }, { status: 400 });
  }

  type AdminUserRecord = Awaited<ReturnType<typeof adminAuth.getUserByEmail>>;
  let fbUser: AdminUserRecord | null = await adminAuth.getUserByEmail(email).catch(() => null);

  if (!fbUser) {
    fbUser = await adminAuth.createUser({
      email,
      ...(phone ? { phoneNumber: phone } : {}),
      ...(password ? { password } : {}),
      displayName: fullName,
    });
  } else if (password) {
    await adminAuth.updateUser(fbUser.uid, {
      email,
      ...(phone ? { phoneNumber: phone } : {}),
      password,
      displayName: fullName,
    });
  }

  if (!fbUser) {
    return NextResponse.json({ error: 'USER_CREATE_FAILED' }, { status: 500 });
  }

  await adminAuth.setCustomUserClaims(fbUser.uid, {
    role: 'super_admin',
    superAdmin: true,
  });

  const db = getAdminFirestore();
  let memberCode = 'SA001';
  if (db) {
    const existingDoc = await db.collection('users').doc(fbUser.uid).get();
    memberCode = existingDoc.data()?.memberId || (await nextSequentialId('SA'));

    await db.collection('users').doc(fbUser.uid).set(
      {
        uid: fbUser.uid,
        memberId: memberCode,
        email,
        phone: phone || fbUser.phoneNumber || null,
        displayName: fullName,
        role: 'super_admin',
        isSuperAdmin: true,
        kycStatus: 'approved',
        status: 'active',
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    await db.collection('admins').doc(fbUser.uid).set(
      {
        uid: fbUser.uid,
        memberId: memberCode,
        email,
        displayName: fullName,
        role: 'super_admin',
        isSuperAdmin: true,
        active: true,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    await db.collection('wallets').doc(fbUser.uid).set(
      {
        uid: fbUser.uid,
        memberId: memberCode,
        currency: 'XAF',
        balance: 0,
        points: 0,
        status: 'active',
      },
      { merge: true },
    );
  }

  return NextResponse.json({
    ok: true,
    uid: fbUser.uid,
    memberId: memberCode,
    email,
    role: 'super_admin',
  });
}