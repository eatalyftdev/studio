import { NextRequest, NextResponse } from 'next/server'
import { adminAuth } from '@/lib/firebase/admin'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const { uid, role = 'customer', phone = null, displayName } = await req.json()

    if (!uid) {
      return NextResponse.json({ error: 'uid required' }, { status: 400 })
    }

    const existing = (await adminAuth.getUser(uid)).customClaims ?? {}
    await adminAuth.setCustomUserClaims(uid, { ...existing, role })

    try {
      const supabase = createServerSupabaseClient()
      const fbUser   = await adminAuth.getUser(uid)

      await (supabase as any)
        .from('profiles')
        .upsert({
          firebase_uid: uid,
          email:        fbUser.email,
          display_name: displayName ?? fbUser.displayName,
          phone,
          role,
          status:       role === 'customer' ? 'active' : 'pending',
          must_change_password: false,
          updated_at:   new Date().toISOString(),
        }, { onConflict: 'firebase_uid' })
    } catch {
      // Non-fatal: Supabase profile sync failure doesn't block auth
    }

    return NextResponse.json({ ok: true, role })

  } catch (err: any) {
    console.error('[set-role]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
