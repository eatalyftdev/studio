import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';
import { validateSession } from '@/lib/auth/session-store';
import { canonicalRole, isAdminRole } from '@/lib/auth/role-canonical';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STAFF_PERMISSION_DEFAULTS: Record<string, string[]> = {
  superadmin: ['*'],
  admin: ['*'],
  wallet_operator: ['transactions', 'payouts', 'commissions', 'wallets', 'refunds'],
  finance_reviewer: ['transactions', 'payouts', 'commissions', 'wallets', 'currencies:view'],
  support: ['tickets', 'users', 'messages'],
  accountant: ['transactions', 'payouts', 'commissions', 'currencies:view'],
};

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const claims = await verifySession(token);
    if (!claims?.uid || !claims.jti) return NextResponse.json({ user: null }, { status: 200 });

    const [session] = await Promise.all([validateSession(claims.jti)]);

    if (!session || session.uid !== claims.uid || canonicalRole(session.role) !== canonicalRole(claims.role)) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    const role = canonicalRole(claims.role);

    // ── Staff roles resolve via Firestore admins/{uid}, never requiring users/{uid} ──
    if (isAdminRole(role)) {
      let firestoreRole = role;
      let permissions: string[] = STAFF_PERMISSION_DEFAULTS[role] ?? [];

      const db = getAdminFirestore();
      if (db) {
        try {
          const doc = await db.collection('admins').doc(claims.uid).get();
          if (doc.exists) {
            const data = doc.data() || {};
            firestoreRole = canonicalRole(data.role ?? role);
            if (Array.isArray(data.permissions)) {
              permissions = data.permissions.filter((p: unknown): p is string => typeof p === 'string');
            } else if (firestoreRole === 'superadmin' || firestoreRole === 'admin') {
              permissions = ['*'];
            }
          }
        } catch {
          /* fall through to session-claims role */
        }
      }

      return NextResponse.json({
        user: {
          uid: claims.uid,
          email: claims.email ?? null,
          name: claims.email ?? null,
          phone: null,
          role: firestoreRole,
          status: 'active',
          permissions,
          isSuperAdmin: firestoreRole === 'superadmin',
          mustChangePassword: claims.mustChangePassword === true,
        },
      }, { headers: { 'Cache-Control': 'no-store, private' } });
    }

    // ── Non-staff (customer, vendor, driver, etc.) resolve via MariaDB users table ──
    const [rows] = await dbQuery<(RowDataPacket & {
      uid: string; email: string | null; phone: string | null; full_name: string; status: string; role_slug: string; permission_slug: string | null;
    })[]>(
      `SELECT u.uid,u.email,u.phone,u.full_name,u.status,r.slug AS role_slug,p.slug AS permission_slug
       FROM users u
       INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
       INNER JOIN roles r ON r.id=ur.role_id
       LEFT JOIN role_permissions rp ON rp.role_id=r.id
       LEFT JOIN permissions p ON p.id=rp.permission_id
       WHERE u.uid=? AND u.status='active'`,
      [claims.uid],
    );

    const activeRole = rows.find(row => canonicalRole(row.role_slug) === canonicalRole(claims.role));
    if (!activeRole) return NextResponse.json({ user: null }, { status: 200 });

    const permissions = [...new Set(rows.map(row => row.permission_slug).filter((value): value is string => Boolean(value)))];
    return NextResponse.json({
      user: {
        uid: activeRole.uid, email: activeRole.email, name: activeRole.full_name,
        phone: activeRole.phone, role: canonicalRole(activeRole.role_slug),
        status: activeRole.status, permissions,
        isSuperAdmin: canonicalRole(activeRole.role_slug) === 'superadmin',
        mustChangePassword: claims.mustChangePassword === true,
      },
    }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error) {
    console.error('[/api/auth/me] session verification failed:', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'AUTH_DATABASE_UNAVAILABLE' }, { status: 503 });
  }
}
