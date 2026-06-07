'use server'

import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'

const ROLE_DASHBOARD: Record<string, string> = {
  superadmin:   '/admin/dashboard',
  admin:        '/admin/dashboard',
  accountant:   '/ledger/dashboard',
  dispatch:     '/dispatch/dashboard',
  agency_owner: '/agency/dashboard',
  sub_agent:    '/station/dashboard',
  influencer:   '/creator/dashboard',
  creator:      '/creator/dashboard',
  driver:       '/driver/dashboard',
  agent:        '/agent/dashboard',
  handyman:     '/handyman/dashboard',
  nanny:        '/nanny/dashboard',
  maid:         '/nanny/dashboard',
  hotel:        '/hotel/dashboard',
  vendor:       '/vendor/dashboard',
  customer:     '/user/dashboard',
}

export async function signInWithEmail(email: string, password: string) {
  const supabase = await createServerSupabaseClient()

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    return { error: error.message }
  }

  const role       = data.user?.app_metadata?.role as string | undefined
  const mustChange = data.user?.app_metadata?.must_change_password as boolean | undefined
  const status     = data.user?.app_metadata?.status as string | undefined

  if (mustChange) {
    redirect('/admin/change-password')
  }

  if (status === 'suspended') {
    await supabase.auth.signOut()
    return { error: 'Your account has been suspended. Please contact support.' }
  }

  if (status === 'pending') {
    redirect('/auth/pending')
  }

  redirect(ROLE_DASHBOARD[role ?? ''] ?? '/user/dashboard')
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
  role: string = 'customer'
) {
  const supabase = await createServerSupabaseClient()

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: displayName,
        role,
      },
    },
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true, message: 'Check your email to confirm your account.' }
}

export async function signOut() {
  const supabase = await createServerSupabaseClient()
  await supabase.auth.signOut()
  redirect('/auth/login')
}

export async function getServerUser() {
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) return null
  return user
}
