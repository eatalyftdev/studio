'use server'

import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { getDashboardForRole, getLoginForRole } from '@/lib/auth/roles'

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

  redirect(getDashboardForRole(role ?? 'customer'))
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

export async function signOut(currentPath?: string) {
  const supabase = await createServerSupabaseClient()
  await supabase.auth.signOut()
  redirect(getLoginForRole('customer'))
}

export async function getServerUser() {
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) return null
  return user
}
