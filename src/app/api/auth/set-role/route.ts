import { NextRequest, NextResponse } from 'next/server'
import { adminAuth } from '@/lib/firebase/admin'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ROLE_COLLECTION_MAP: Record<string, string> = {
  user:         'users',
  customer:     'users',
  driver:       'drivers',
  vendor:       'vendors',
  agent:        'agents',
  handyman:     'handymen',
  nanny:        'nannies',
  hotel:        'hotels',
  creator:      'creators',
  dispatch:     'dispatch',
  agency:       'agencies',
  bus_operator: 'bus_operators',
  store:        'stores',
  staff:        'staff',
  admin:        'admins',
  superadmin:   'admins',
  ledger:       'accountants',
}

export async function POST(req: NextRequest) {
  try {
    const { uid, role = 'customer', phone = null, displayName } = await req.json()

    if (!uid) {
      return NextResponse.json({ error: 'uid required' }, { status: 400 })
    }

    // Set Firebase custom claims
    const existing = (await adminAuth.getUser(uid)).customClaims ?? {}
    await adminAuth.setCustomUserClaims(uid, { ...existing, role })

    // Sync profile to Firestore role collection
    try {
      const db = getAdminFirestore()
      const fbUser = await adminAuth.getUser(uid)
      if (db) {
        const collection = ROLE_COLLECTION_MAP[role] ?? 'users'
        await db.collection(collection).doc(uid).set({
          uid,
          email:     fbUser.email ?? null,
          name:      displayName ?? fbUser.displayName ?? null,
          phone:     phone ?? fbUser.phoneNumber ?? null,
          role,
          status:    ['customer', 'user'].includes(role) ? 'active' : 'pending',
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true })
      }
    } catch (fsErr) {
      console.warn('[set-role] Firestore sync failed (non-fatal):', fsErr)
    }

    return NextResponse.json({ ok: true, role })

  } catch (err: any) {
    console.error('[set-role]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
