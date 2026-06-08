'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getDashboardForRole } from '@/lib/auth/roles'

interface UseLoginOptions {
  /** Roles allowed on this login page. Empty = no restriction (any role). */
  allowedRoles?: string[]
}

export function useLogin(options: UseLoginOptions = {}) {
  const router   = useRouter()
  const supabase = createClient()

  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const login = async (email: string, password: string) => {
    setLoading(true)
    setError(null)

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email:    email.trim().toLowerCase(),
        password,
      })

      if (signInError) {
        setError(
          signInError.message === 'Invalid login credentials'
            ? 'Incorrect email or password.'
            : signInError.message
        )
        return
      }

      if (!data.session || !data.user) {
        setError('Login failed — please try again.')
        return
      }

      const role   = (data.user.app_metadata?.role   as string | undefined) ?? 'customer'
      const status = (data.user.app_metadata?.status as string | undefined) ?? 'active'
      const mustChangePw = data.user.app_metadata?.must_change_password === true

      // Suspended accounts
      if (status === 'suspended') {
        await supabase.auth.signOut()
        setError('Your account has been suspended. Please contact support.')
        return
      }

      // Portal role gate: if this login page restricts roles, enforce it
      if (options.allowedRoles && options.allowedRoles.length > 0) {
        if (!options.allowedRoles.includes(role)) {
          await supabase.auth.signOut()
          setError('You do not have access to this portal.')
          return
        }
      }

      // must_change_password gate
      if (mustChangePw) {
        // Force-refresh so middleware sees the new cookie, then navigate
        router.refresh()
        router.replace('/admin/change-password')
        return
      }

      // ── Critical: router.refresh() tells Next.js to re-run middleware
      // with the newly written cookie BEFORE navigating.
      router.refresh()

      // Navigate to role dashboard — replace so back button can't return to login
      router.replace(getDashboardForRole(role))

    } catch (err) {
      setError('An unexpected error occurred. Please try again.')
      console.error('[useLogin] error:', err)
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    await supabase.auth.signOut()
    router.refresh()
    router.replace('/login')
  }

  return { login, logout, loading, error, setError }
}
