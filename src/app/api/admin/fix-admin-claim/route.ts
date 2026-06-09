/**
 * POST /api/admin/fix-admin-claim
 *
 * Emergency endpoint: stamps the correct Firebase custom-claim `role` on a
 * user account so that all subsequent logins pick up the right role from the
 * token (no Firestore round-trip needed).
 *
 * Auth: requires the ADMIN_SECRET header  →  Authorization: Bearer <ADMIN_SECRET>
 *
 * Body (JSON):
 *   { email: string, role?: string }   — looks up by email, defaults role to 'admin'
 *   { uid:   string, role?: string }   — looks up by uid directly
 *
 * Example:
 *   curl -X POST https://<host>/api/admin/fix-admin-claim \
 *     -H "Authorization: Bearer $ADMIN_SECRET" \
 *     -H "Content-Type: application/json" \
 *     -d '{"email":"admin@eatalyft.cm","role":"admin"}'
 */

import { NextRequest, NextResponse } from 'next/server'
import { adminAuth } from '@/lib/firebase/admin'
import { getAdminFirestore } from '@/lib/firebase-admin'

export const runtime  = 'nodejs'
export const dynamic  = 'force-dynamic'

export async function POST(request: NextRequest): Promise<NextResponse> {
  // ── Auth: ADMIN_SECRET only ────────────────────────────────────────────────
  const secret = process.env.ADMIN_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'ADMIN_SECRET not configured on this server.' }, { status: 503 })
  }

  const authHeader = request.headers.get('Authorization') ?? ''
  const bearer     = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (bearer !== secret) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
  }

  // ── Parse body ─────────────────────────────────────────────────────────────
  let body: { email?: string; uid?: string; role?: string }
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 })
  }

  const targetRole: string = body.role || 'admin'

  if (!body.email && !body.uid) {
    return NextResponse.json({ error: 'Provide either `email` or `uid`.' }, { status: 400 })
  }

  // ── Resolve Firebase user ──────────────────────────────────────────────────
  let uid: string
  let email: string

  try {
    if (body.uid) {
      const fbUser = await adminAuth.getUser(body.uid)
      uid   = fbUser.uid
      email = fbUser.email ?? body.uid
    } else {
      const fbUser = await adminAuth.getUserByEmail(body.email!)
      uid   = fbUser.uid
      email = fbUser.email ?? body.email!
    }
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Firebase user not found.', detail: err?.message },
      { status: 404 }
    )
  }

  // ── Stamp custom claim ─────────────────────────────────────────────────────
  try {
    const existing = (await adminAuth.getUser(uid)).customClaims ?? {}
    await adminAuth.setCustomUserClaims(uid, { ...existing, role: targetRole })
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Failed to set custom claim.', detail: err?.message },
      { status: 500 }
    )
  }

  // ── Ensure admins/{uid} document exists in Firestore ──────────────────────
  try {
    const db = getAdminFirestore()
    if (db) {
      const adminRef  = db.collection('admins').doc(uid)
      const adminSnap = await adminRef.get()
      if (!adminSnap.exists) {
        await adminRef.set({
          uid,
          email,
          role:        targetRole,
          isSuperAdmin: targetRole === 'superadmin',
          permissions: targetRole === 'superadmin' ? ['*'] : [],
          status:      'active',
          createdAt:   new Date(),
          updatedAt:   new Date(),
        })
      } else {
        await adminRef.update({ role: targetRole, updatedAt: new Date() })
      }
    }
  } catch (err: any) {
    // Non-fatal — claim is already set
    console.warn('[fix-admin-claim] Firestore upsert failed (non-fatal):', err?.message)
  }

  return NextResponse.json({
    success: true,
    uid,
    email,
    role:    targetRole,
    message: `Custom claim role='${targetRole}' set on ${email}. The user must sign out and back in for it to take effect.`,
  })
}
