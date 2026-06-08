'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { firebaseAuth } from '@/lib/firebase/client'
import { ALL_LOGIN_PAGES, getLoginForPath } from '@/lib/auth/roles'

/**
 * Listens for Firebase sign-out events and clears the server session cookie.
 * Sign-in routing is handled by useLogin + middleware — no logic needed here.
 */
export function AuthListener() {
  const router   = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (firebaseUser) => {
      if (!firebaseUser) {
        const isLoginPage = ALL_LOGIN_PAGES.some(
          p => pathname === p || pathname.startsWith(p + '/')
        )
        if (!isLoginPage) {
          fetch('/api/auth/session', { method: 'DELETE' }).finally(() => {
            router.replace(getLoginForPath(pathname))
          })
        }
      }
    })

    return unsub
  }, [pathname])

  return null
}
