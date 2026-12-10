import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';
import { dbExecute, dbQuery } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/bootstrap
 * Header: x-bootstrap-secret: <ADMIN_BOOTSTRAP_SECRET>
 * Body: { email: string, phone?: string, password: string, fullName?: string }
 * Creates or promotes a Super Admin across Firebase Auth, MariaDB (users + user_roles), and Firestore.
 */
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
    role: 'admin',
    superAdmin: true,
  });

  await dbExecute(
    `INSERT IGNORE INTO roles (slug, name, description) VALUES ('admin', 'Super Administrator', 'Full platform administrative access')`,
  ).catch(() => {});

  await ensureFirebaseUserProfile({
    uid: fbUser.uid,
    email: email || fbUser.email || null,
    phone: phone || fbUser.phoneNumber || null,
    fullName,
    role: 'admin',
    emailVerified: true,
    phoneVerified: true,
    status: 'active',
  });

  const roleRows = await dbQuery<RowDataPacket[]>(`SELECT id FROM roles WHERE slug='admin' LIMIT 1`).catch(() => []);
  if (roleRows[0]?.id) {
    await dbExecute(
      `INSERT INTO user_roles (uid, role_id, is_primary, status)
       VALUES (?, ?, 1, 'active')
       ON DUPLICATE KEY UPDATE is_primary=1, status='active'`,
      [fbUser.uid, roleRows[0].id],
    ).catch(() => {});
  }

  const db = getAdminFirestore();
  if (db) {
    await db.collection('users').doc(fbUser.uid).set(
      {
        uid: fbUser.uid,
        email: email || fbUser.email || null,
        phone: phone || fbUser.phoneNumber || null,
        displayName: fullName,
        role: 'admin',
        isSuperAdmin: true,
        kycStatus: 'approved',
        status: 'active',
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  }

  return NextResponse.json({
    ok: true,
    uid: fbUser.uid,
    email: email || fbUser.email || null,
    phone: phone || fbUser.phoneNumber || null,
    role: 'admin',
  });
}