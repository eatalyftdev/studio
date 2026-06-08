'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getDashboardForRole, getLoginForPath, ALL_LOGIN_PAGES } from '@/lib/auth/roles'

export function AuthListener() {
  const router   = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    const supabase = createClient()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session) {
          const role = (session.user.app_metadata?.role as string | undefined) ?? 'customer'
          await router.refresh()
          // Only auto-redirect if currently on a login page
          if (ALL_LOGIN_PAGES.some(p => pathname === p || pathname.startsWith(p + '/'))) {
            router.replace(getDashboardForRole(role))
          }
        }

        if (event === 'SIGNED_OUT') {
          router.refresh()
          // Route to the login page appropriate for the current section
          router.replace(getLoginForPath(pathname))
        }

        if (event === 'TOKEN_REFRESHED') {
          // Silently keep the server cache in sync
          router.refresh()
        }

        if (event === 'PASSWORD_RECOVERY') {
          router.push('/auth/update-password')
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [pathname])

  return null
}
