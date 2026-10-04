/**
 * POST  /api/auth/session  — exchange Firebase ID token for HS256 session cookie
 * DELETE /api/auth/session  — clear session cookie (logout)
 *
 * Flow:
 *   1. Client signs in with Firebase Auth → gets short-lived ID token
 *   2. POST here with idToken → verify with Firebase Admin → mint HS256 JWT
 *   3. HS256 JWT set as HTTP-only cookie (__eatalyft_session)
 *   4. Middleware reads + verifies cookie using jose (edge-compatible, no DB)
 *
 * Role resolution order (most-specific first):
 *   a. Firebase custom claim `role` on the token                 (fast, no DB)
 *   b. Firestore `admins/{uid}`  → role field or 'admin'         (fallback)
 *   c. Firestore `users/{uid}`   → role field                    (fallback)
 *   d. Implicit Firestore checks for driver/vendor/agent/etc.    (fallback)
 *
 * When a role is resolved from Firestore the custom claim is auto-stamped so
 * subsequent logins skip the DB round-trip.
 */
import { adminAuth } from '@/lib/firebase/admin'
import {
  signSession,
  buildCookieAttributes,
  isSessionConfigured,
  verifySession,
  createSessionId,
  SESSION_COOKIE,
} from '@/lib/session-jwt'
import { NextRequest, NextResponse } from 'next/server'
import {
  clientIpFromHeaders,
  deviceLabelFromUserAgent,
  recordDeviceSession,
  resolveProfileId,
  revokeDeviceSession,
} from '@/lib/auth/device-sessions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 503 body for server misconfiguration. `code` is stable, values never leak. */
function misconfigured(detail: string, code: string): NextResponse {
  return NextResponse.json({ error: 'server_misconfigured', code, detail }, { status: 503 })
}

/** Firestore collection → role value mapping for implicit role detection.
 *  Checked in order — most-specific first. `users` is NOT in this list;
 *  customers remain in `users` and are handled by the fallback below.
 */
const COLLECTION_ROLES: Array<{ collection: string; role: string }> = [
  { collection: 'admins',           role: 'admin'          },
  { collection: 'drivers',          role: 'driver'         },
  { collection: 'vendors',          role: 'vendor'         },
  { collection: 'delivery_agents',  role: 'agent'          },
  { collection: 'agents',           role: 'agent'          },
  { collection: 'handymen',         role: 'handyman'       },
  { collection: 'nannies',          role: 'nanny'          },
  { collection: 'hotel_managers',   role: 'hotel_manager'  },
  { collection: 'agency_managers',  role: 'agency_manager' },
  { collection: 'agencies',         role: 'agency_manager' },
  { collection: 'sub_agents',       role: 'sub_agent'      },
  { collection: 'creators',         role: 'creator'        },
  { collection: 'dispatch',         role: 'dispatch'       },
  { collection: 'realtors',         role: 'realtor'        },
]

/**
 * When the Firebase token has no role claim (or defaults to 'customer'),
 * look the user up in role-specific Firestore collections to find their
 * actual role. Auto-stamps the custom claim on the first successful lookup.
 */
async function resolveRoleFromFirestore(uid: string): Promise<string | null> {
  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin')
    const db = getAdminFirestore()
    if (!db) return null

    // 1. Check admins collection first — admins have a role field that may
    //    be 'superadmin', 'admin', 'accountant', 'dispatch', etc.
    const adminSnap = await db.collection('admins').doc(uid).get()
    if (adminSnap.exists) {
      const data = adminSnap.data()!
      const resolvedRole: string = data.role || 'admin'
      adminAuth.setCustomUserClaims(uid, { role: resolvedRole }).catch(() => {})
      console.log(`[session] Resolved role '${resolvedRole}' from admins collection for uid=${uid}`)
      return resolvedRole
    }

    // NOTE: we deliberately do NOT fall back to the `users` collection here.
    // Admins are only ever stored in the `admins` collection.  Reading a role
    // from `users` would let a regular customer account masquerade as a
    // non-customer role if their `users` doc happens to carry a stale `role`
    // field from a previous session.

    // 2. Implicit collection membership — if the user doc exists in a role
    //    collection, infer the role from the collection name
    for (const entry of COLLECTION_ROLES.slice(1)) {  // admins already checked
      const snap = await db.collection(entry.collection).doc(uid).get()
      if (snap.exists) {
        const data      = snap.data()!
        const dataRole  = (data.role as string | undefined) || entry.role
        adminAuth.setCustomUserClaims(uid, { role: dataRole }).catch(() => {})
        console.log(`[session] Resolved role '${dataRole}' from ${entry.collection} for uid=${uid}`)
        return dataRole
      }
    }

    // 3. Check users collection — a doc with role: 'user' or 'customer' means
    //    it's a standard customer account (no need to keep the old 'user' string)
    const userSnap = await db.collection('users').doc(uid).get()
    if (userSnap.exists) {
      const data = userSnap.data()!
      const rawRole: string = data.role || 'customer'
      // Normalise 'user' → 'customer' for old accounts
      const dataRole = rawRole === 'user' ? 'customer' : rawRole
      // Only return here if it's a non-driver/vendor/etc. customer record
      if (dataRole === 'customer') {
        adminAuth.setCustomUserClaims(uid, { role: 'customer' }).catch(() => {})
        return 'customer'
      }
    }

    return null
  } catch (err: any) {
    console.warn('[session] Firestore role-fallback failed (non-fatal):', err?.message)
    return null
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSessionConfigured()) {
    return misconfigured(
      'SESSION_JWT_SECRET missing or too short',
      'SESSION_JWT_SECRET_UNCONFIGURED',
    )
  }

  let body: { idToken?: string; rememberMe?: boolean; fcmToken?: string; deviceLabel?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const { idToken, rememberMe = false, fcmToken, deviceLabel } = body

  if (!idToken || typeof idToken !== 'string') {
    return NextResponse.json({ error: 'missing_id_token' }, { status: 400 })
  }

  let uid: string
  let email: string | null
  let name:  string | null
  let role:  string
  let mustChangePassword: boolean

  try {
    const decoded = await adminAuth.verifyIdToken(idToken)
    uid   = decoded.uid
    email = decoded.email ?? null
    name  = (decoded.name as string | undefined) ?? null
    role  = (decoded.role as string | undefined) ?? ''
    mustChangePassword = decoded.must_change_password === true
  } catch (err: any) {
    console.error('[/api/auth/session] verifyIdToken failed:', err?.message)
    return NextResponse.json(
      { error: 'invalid_id_token', detail: err?.message },
      { status: 401 }
    )
  }

  // ── ADMIN_UID hard-wire ────────────────────────────────────────────────────
  // The designated super-admin UID (set via ADMIN_UID env var) always receives
  // the 'superadmin' role regardless of custom claims.  This mirrors the same
  // check in resolveAdminContext() and ensures the console owner can always log
  // in even before custom claims are stamped.
  const designatedAdminUid =
    process.env.ADMIN_UID || process.env.NEXT_PUBLIC_ADMIN_UID || ''
  if (designatedAdminUid && uid === designatedAdminUid) {
    role = 'superadmin'
    // Non-blocking: stamp the claim so future token decodes carry the role.
    adminAuth.setCustomUserClaims(uid, { role: 'superadmin', isSuperAdmin: true }).catch(() => {})
    console.log(`[session] ADMIN_UID match — granted 'superadmin' to uid=${uid}`)
  }

  // ── Role normalisation ────────────────────────────────────────────────────
  // Old accounts may carry the stale claim `role: 'user'` (before we switched
  // to `'customer'`). Normalise it here so portal role-gates work correctly.
  if (role === 'user') {
    role = 'customer'
    // Stamp the corrected claim so future logins skip this branch.
    adminAuth.setCustomUserClaims(uid, { role: 'customer' }).catch(() => {})
    console.log(`[session] Normalised stale role 'user' → 'customer' for uid=${uid}`)
  }

  // ── Role resolution fallback ───────────────────────────────────────────────
  // If the Firebase token has no role claim (or an empty one), the user was
  // created before custom claims were stamped.  Fall back to Firestore so that
  // admin@eatalyft.cm and other pre-claim users can still log in, and stamp
  // the claim so the next login is instantaneous.
  if (!role || role === 'customer') {
    const firestoreRole = await resolveRoleFromFirestore(uid)
    if (firestoreRole) {
      role = firestoreRole
    } else {
      // Genuine customer — keep the default
      role = 'customer'
    }
  }

  // ── FCM token — persist in custom claims alongside role ───────────────────
  if (fcmToken && typeof fcmToken === 'string') {
    try {
      const existing = (await adminAuth.getUser(uid)).customClaims ?? {}
      await adminAuth.setCustomUserClaims(uid, { ...existing, role, fcmToken })
    } catch {
      // Non-fatal
    }
  }

  const sessionId = createSessionId()
  const jwt      = await signSession({ uid, role, email, rememberMe, mustChangePassword, sessionId })
  const cookie = buildCookieAttributes({ rememberMe })

  const response = NextResponse.json({
    success: true,
    ok: true,
    role,
    uid,
    name,
    mustChangePassword,
    sessionId,
  })

  response.cookies.set({ ...cookie.options, name: cookie.name, value: jwt })

  // ── Register this device (best-effort) ───────────────────────────────────
  // Recorded AFTER the cookie is minted so a registry outage can never block
  // login. Adds a row only: it never revokes other devices' sessions, so
  // signing in here leaves existing devices signed in.
  void (async () => {
    try {
      const profileId = await resolveProfileId(uid)
      if (!profileId) return
      const userAgent = request.headers.get('user-agent')
      const label = deviceLabel?.trim() || deviceLabelFromUserAgent(userAgent)
      const ip = clientIpFromHeaders(request.headers)
      await recordDeviceSession({
        profileId,
        sessionId,
        deviceLabel: label,
        userAgent,
        ipAddress: ip,
      })
      await notifyNewLogin({ uid, role, deviceLabel: label, ipAddress: ip })
    } catch {
      /* registry/notification failures must never fail login */
    }
  })()

  return response
}

/** New-login alert. Best-effort; resolves the notify user without a hard dep. */
async function notifyNewLogin(input: {
  uid: string
  role: string
  deviceLabel: string
  ipAddress: string | null
}): Promise<void> {
  try {
    const { fetchUserForNotification, notifyUser, NotificationEvent } =
      await import('@/lib/notifications')
    const user = await fetchUserForNotification(input.uid)
    if (!user) return
    // FCM only: there is no 'inapp' channel in this codebase, and adding one
    // would mean changing the dispatcher contract, not a call site.
    await notifyUser(user, ['fcm'], NotificationEvent.NEW_DEVICE_LOGIN, {
      device: input.deviceLabel,
      ip: input.ipAddress ?? 'unknown',
      role: input.role,
    })
  } catch {
    /* never block on notification delivery */
  }
}

/**
 * DELETE /api/auth/session — idempotent logout for THIS device.
 *
 * Contract:
 *  - Never returns 500. A failed revoke still clears the cookie and returns 200,
 *    because the caller's intent ("log me out here") is satisfied by the cookie
 *    clear regardless of the audit row.
 *  - Idempotent: logging out twice, or with no cookie at all, is a 200 no-op.
 *  - Revokes only this device's session row. Other devices stay signed in.
 */
export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const cookieName = SESSION_COOKIE
  let revoked = false

  try {
    // Identify this device's session from the cookie being cleared.
    const token = request.cookies.get(cookieName)?.value
    const claims = token ? await verifySession(token) : null

    if (claims?.jti) {
      const profileId = await resolveProfileId(claims.uid)
      if (profileId) revoked = await revokeDeviceSession(profileId, claims.jti, 'logout')
    }
  } catch (err) {
    // Deliberately swallowed — see contract above.
    console.warn('[/api/auth/session] logout revoke step failed (cookie still cleared):', (err as Error)?.message)
  }

  try {
    // Clearing must not depend on buildCookieAttributes succeeding.
    const cookie = buildCookieAttributes({ clearing: true })
    const response = NextResponse.json({ ok: true, revoked })
    response.cookies.set({ ...cookie.options, name: cookie.name, value: '' })
    return response
  } catch (err) {
    console.error('[/api/auth/session] cookie clear failed:', (err as Error)?.message)
    // Last resort: a bare Set-Cookie with no dependency on session config.
    const response = NextResponse.json({ ok: true, revoked, degraded: true })
    response.cookies.set({
      name: cookieName,
      value: '',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    })
    return response
  }
}
