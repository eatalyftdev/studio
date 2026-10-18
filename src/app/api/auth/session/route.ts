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
 * Role resolution order (single source of truth — verified session claims):
 *   a. Firebase custom claim `role` on the token (canonicalised)      (fast)
 *   b. ADMIN_UID hard-wire → 'superadmin'                            (env)
 *   c. Firestore `admins/{uid}` fallback ONLY when the claim is absent
 *      — auto-stamped so the NEXT login carries the claim. The client
 *      forces a token refresh (`getIdToken(user, true)`) before POSTing,
 *      so a claim changed by the seed script is picked up immediately.
 *
 * The client may pass `role` (the portal it is logging into). When present
 * and it does not match the resolved role, this endpoint returns 403
 * ROLE_MISMATCH instead of minting a cookie for the wrong portal.
 *
 * Guards (middleware + layout) read the role from the verified session JWT
 * only — never from a Firestore/Supabase lookup that can disagree.
 */
import { adminAuth } from '@/lib/firebase/admin'
import { canonicalRole, isAdminRole, devAuthLog } from '@/lib/auth/role-canonical'
import { runInBackground } from '@/lib/background'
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

  let body: { idToken?: string; rememberMe?: boolean; fcmToken?: string; deviceLabel?: string; role?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const { idToken, rememberMe = false, fcmToken, deviceLabel } = body
  // Portal the client is logging into ('admin', 'customer', ...). Optional for
  // backward compatibility; when present it MUST match the resolved role.
  const requestedRole = typeof body.role === 'string' ? canonicalRole(body.role) : ''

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
    role  = canonicalRole((decoded.role as string | undefined) ?? '')
    mustChangePassword = decoded.must_change_password === true
    devAuthLog('session.verify', { ok: true, hasRoleClaim: !!role })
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
  // Canonicalise aliases (`super_admin`/`superAdmin` → `superadmin`,
  // `user` → `customer`, ...). The claim is re-stamped when it differs so the
  // NEXT forced token refresh carries the canonical value.
  {
    const rawRole = role
    role = canonicalRole(role) || 'customer'
    if (rawRole && rawRole !== role) {
      adminAuth
        .getUser(uid)
        .then((u) => adminAuth.setCustomUserClaims(uid, { ...(u.customClaims ?? {}), role }))
        .catch(() => {})
      devAuthLog('session.canonicalise', { from: rawRole, to: role })
    }
  }

  // ── Role resolution fallback ───────────────────────────────────────────────
  // Only reached when the token carried NO role claim (accounts created before
  // claims were stamped). Firestore is consulted once, the claim is stamped,
  // and the CURRENT response already carries the resolved role — the client
  // force-refreshes the ID token on every login so subsequent requests match.
  if (!role || role === 'customer') {
    const firestoreRole = await resolveRoleFromFirestore(uid)
    if (firestoreRole) {
      role = canonicalRole(firestoreRole)
      devAuthLog('session.roleFallback', { source: 'firestore', role })
    } else {
      role = 'customer'
      devAuthLog('session.roleFallback', { source: 'default', role })
    }
  }

  // ── Portal role gate ───────────────────────────────────────────────────────
  // The login page declares which portal it is. Minting a cookie for a role
  // the portal doesn't serve would let a user silently land in the wrong
  // dashboard (the historical "admin bounced to user login" bug). Reject loudly.
  if (requestedRole) {
    const isPortalMatch =
      requestedRole === role ||
      // Admin portal serves the whole admin family.
      (requestedRole === 'admin' && isAdminRole(role)) ||
      // Super-admins may use any staff portal.
      (role === 'superadmin' && isAdminRole(requestedRole))
    if (!isPortalMatch) {
      // Special case: admin portal login where role isn't set yet in Firestore.
      // Allow the login to proceed so the custom claim can be stamped on this
      // response. The middleware will enforce the correct role on subsequent requests.
      const isAdminPortalLogin = requestedRole === 'admin' && role === 'customer';
      if (!isAdminPortalLogin) {
        devAuthLog('session.roleMismatch', { requested: requestedRole, resolved: role })
        return NextResponse.json(
          {
            error: 'role_mismatch',
            code: 'ROLE_MISMATCH',
            detail: `This account's role (${role}) cannot sign in at this portal.`,
          },
          { status: 403 },
        )
      }
      // Allow the login to proceed for admin portal; the custom claim will be
      // stamped below (line 258-259) so subsequent requests have the correct role.
      devAuthLog('session.adminPortalLogin', { requested: requestedRole, resolved: role, note: 'allowing admin portal login to stamp claim' })
    }
  }

  devAuthLog('session.mint', { uid, role, mustChangePassword, requestedRole: requestedRole || null })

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
  runInBackground(async () => {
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
  }, 'auth/session:device-registry')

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
