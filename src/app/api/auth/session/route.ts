/**
 * Web session exchange and logout.
 * Firebase verifies identity; MariaDB is authoritative for account status,
 * assigned roles and revocable application sessions. No Firestore role lookup.
 */
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { adminAuth } from '@/lib/firebase/admin';
import { dbQuery } from '@/lib/db/mysql';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';
import { createSession, rotateRefreshToken, revokeSession } from '@/lib/auth/session-store';
import { signRefreshToken } from '@/lib/auth/jwt-tokens';
import type { UserRole } from '@/lib/auth/types';
import { canonicalRole, isAdminRole, devAuthLog } from '@/lib/auth/role-canonical';
import {
  signSession, buildCookieAttributes, isSessionConfigured, verifySession,
  SESSION_COOKIE,
} from '@/lib/session-jwt';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function misconfigured(): NextResponse {
  return NextResponse.json(
    { error: 'server_misconfigured', code: 'SESSION_JWT_SECRET_UNCONFIGURED' },
    { status: 503 },
  );
}

type RoleRow = RowDataPacket & {
  uid:string; email:string|null; full_name:string; status:string; role_slug:string; is_primary:number; profile_json:unknown;
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSessionConfigured()) return misconfigured();

  let body: { idToken?:string; rememberMe?:boolean; fcmToken?:string; role?:string };
  try { body = await request.json(); }
  catch { return NextResponse.json({error:'invalid_json'},{status:400}); }

  if (typeof body.idToken !== 'string' || !body.idToken) {
    return NextResponse.json({error:'missing_id_token'},{status:400});
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(body.idToken);
  } catch {
    return NextResponse.json({error:'invalid_id_token'},{status:401});
  }

  const requestedRole = body.role ? canonicalRole(body.role) : '';
  try {
    const rows = await dbQuery<RoleRow[]>(
      `SELECT u.uid,u.email,u.full_name,u.status,u.profile_json,r.slug AS role_slug,ur.is_primary
       FROM users u
       INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
       INNER JOIN roles r ON r.id=ur.role_id
       WHERE u.uid=?
       ORDER BY ur.is_primary DESC,r.slug ASC`,
      [decoded.uid],
    );
    if (!rows.length) {
      const claimRole = typeof decoded.role === 'string' ? decoded.role : (requestedRole || 'customer');
      const fallbackRole = claimRole === 'user' ? 'customer' : claimRole;
      await ensureFirebaseUserProfile({
        uid: decoded.uid,
        email: decoded.email ?? null,
        phone: typeof decoded.phone_number === 'string' ? decoded.phone_number : null,
        fullName: typeof decoded.name === 'string' ? decoded.name : (decoded.email ?? decoded.uid),
        role: fallbackRole,
        emailVerified: decoded.email_verified === true,
        phoneVerified: typeof decoded.phone_number === 'string',
        profile: { syncedOnLogin: true },
      });
      const reloaded = await dbQuery<RoleRow[]>(
        `SELECT u.uid,u.email,u.full_name,u.status,u.profile_json,r.slug AS role_slug,ur.is_primary
         FROM users u
         INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
         INNER JOIN roles r ON r.id=ur.role_id
         WHERE u.uid=?
         ORDER BY ur.is_primary DESC,r.slug ASC`,
        [decoded.uid],
      );
      rows.push(...reloaded);
    }
    if(rows[0].status!=='active'){
      const pending=rows[0].status==='pending';
      return NextResponse.json(
        {error:pending?'ACCOUNT_PENDING':'ACCOUNT_INACTIVE',code:pending?'ACCOUNT_PENDING':'ACCOUNT_INACTIVE',
         detail:pending?'Your account is awaiting approval.':'This account is not active.'},
        {status:403},
      );
    }

    const selected = requestedRole
      ? rows.find(row => canonicalRole(row.role_slug) === requestedRole
          || (requestedRole === 'admin' && isAdminRole(row.role_slug)))
      : rows[0];
    if (!selected) {
      return NextResponse.json(
        {error:'role_mismatch',code:'ROLE_MISMATCH',detail:'This account is not assigned to the requested portal.'},
        {status:403},
      );
    }

    const dbRole = selected.role_slug as UserRole;
    const sessionRole = canonicalRole(selected.role_slug);
    const provisionalId = randomUUID();
    const provisionalRefresh = await signRefreshToken({uid:decoded.uid,role:dbRole,sessionId:provisionalId});
    const sessionId = await createSession({
      uid:decoded.uid,role:dbRole,refreshToken:provisionalRefresh,
      ipAddress:request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined,
      deviceInfo:request.headers.get('user-agent') || undefined,
    });
    const refreshToken = await signRefreshToken({uid:decoded.uid,role:dbRole,sessionId});
    await rotateRefreshToken(sessionId,refreshToken);

    if (typeof body.fcmToken === 'string' && body.fcmToken.length <= 4096) {
      try {
        const existing = (await adminAuth.getUser(decoded.uid)).customClaims ?? {};
        await adminAuth.setCustomUserClaims(decoded.uid,{...existing,fcmToken:body.fcmToken});
      } catch { /* FCM registration must not block login. */ }
    }

    let profile:Record<string,unknown>={};
    if(typeof selected.profile_json==='string'){try{profile=JSON.parse(selected.profile_json);}catch{}}
    else if(selected.profile_json && typeof selected.profile_json==='object')profile=selected.profile_json as Record<string,unknown>;
    const mustChangePassword=decoded.must_change_password===true || profile.mustChangePassword===true;
    const jwt = await signSession({
      uid:decoded.uid,role:sessionRole,email:selected.email ?? decoded.email ?? null,
      rememberMe:body.rememberMe === true,
      mustChangePassword,
      sessionId,
    });
    const cookie = buildCookieAttributes({rememberMe:body.rememberMe === true});
    const response = NextResponse.json({
      success:true,ok:true,role:sessionRole,uid:decoded.uid,
      name:selected.full_name,mustChangePassword,sessionId,
    });
    response.cookies.set({...cookie.options,name:cookie.name,value:jwt});
    devAuthLog('session.mint',{uid:decoded.uid,role:sessionRole,sessionId});
    return response;
  } catch (error) {
    console.error('[/api/auth/session] MariaDB session exchange failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'AUTH_DATABASE_UNAVAILABLE'},{status:503});
  }
}

/** Logout revokes the current MariaDB session and clears the browser cookie. */
export async function DELETE(request: NextRequest): Promise<NextResponse> {
  let revoked = false;
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const claims = token ? await verifySession(token) : null;
    if (claims?.jti) {
      await revokeSession(claims.jti);
      revoked = true;
    }
  } catch (error) {
    console.warn('[/api/auth/session] MariaDB session revoke failed:',error instanceof Error?error.message:'unknown');
  }

  const cookie = buildCookieAttributes({clearing:true});
  const response = NextResponse.json({ok:true,revoked});
  response.cookies.set({...cookie.options,name:cookie.name,value:''});
  return response;
}
