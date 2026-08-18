'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { firebaseAuth } from '@/lib/firebase/client'
import { ALL_LOGIN_PAGES, getLoginForPath } from '@/lib/auth/roles'

/** Paths that are publicly accessible without auth — no redirect on sign-out */
const PUBLIC_PATH_PREFIXES = [
  '/',
  '/bus',
  '/trips',
  '/blog',
  '/status',
  '/contact',
  '/faq',
  '/privacy',
  '/terms',
  '/cookie-policy',
  '/forgot-password',
  '/verify',
  '/auth/',
]

function isPublicPath(pathname: string): boolean {
  if (ALL_LOGIN_PAGES.some(p => pathname === p || pathname.startsWith(p + '/'))) return true
  return PUBLIC_PATH_PREFIXES.some(p =>
    p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(p + '/') || pathname.startsWith(p)
  )
}

/**
 * Listens for Firebase sign-out events and clears the server session cookie.
 * Sign-in routing is handled by useLogin + middleware — no logic needed here.
 * Public pages (/bus, /trips, /, etc.) are exempt — unauthenticated browsing is allowed.
 */
export function AuthListener() {
  const router   = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!firebaseAuth) return;

    const unsub = onAuthStateChanged(firebaseAuth, (firebaseUser) => {
      if (!firebaseUser) {
        if (isPublicPath(pathname)) return
        fetch('/api/auth/session', { method: 'DELETE' }).finally(() => {
          router.replace(getLoginForPath(pathname))
        })
      }
    })

    return unsub
  }, [pathname, router])

  return null
}
