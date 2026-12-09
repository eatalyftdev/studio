'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { firebaseAuth } from '@/lib/firebase/client'
import { ALL_LOGIN_PAGES } from '@/lib/auth/roles'
import { getLoginPathForRoute } from '@/lib/route-policy'
import { isPublicPath as isPolicyPublicPath, isAuthPage } from '@/lib/route-policy'
import { devAuthLog } from '@/lib/auth/role-canonical'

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
  // Login/signup and recovery routes are public auth entry points. In
  // particular, /user/signup must never be treated as a protected /user page.
  if (isAuthPage(pathname)) return true;
  // Single policy module is authoritative; the local prefix list below is a
  // fast-path fallback so this listener never redirects off a public page
  // the policy already opened.
  if (isPolicyPublicPath(pathname)) return true
  if (ALL_LOGIN_PAGES.some(p => pathname === p || pathname.startsWith(p + '/'))) return true
  return PUBLIC_PATH_PREFIXES.some(p =>
    p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(p + '/') || pathname.startsWith(p)
  )
}

/**
 * Listens for Firebase sign-out events and clears the server session cookie.
 * Sign-in routing is handled by useLogin + middleware — no logic needed here.
 * Public pages (/bus, /trips, /, etc.) are exempt — unauthenticated browsing is allowed.
 *
 * IMPORTANT: before dropping the server session we VERIFY it against
 * /api/auth/me. `onAuthStateChanged` emits `null` (a) while Firebase is still
 * hydrating from IndexedDB on page load, and (b) permanently in a fresh
 * browser context where only the session cookie was restored. Treating either
 * as a sign-out deleted a perfectly valid __eatalyft_session cookie — the
 * "admin logs in, then the session is dropped" bug. The verified session
 * cookie is the source of truth; only when the SERVER also reports no
 * session do we clear + redirect.
 */
export function AuthListener() {
  const router   = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!firebaseAuth) return;

    let initialLoad = true;

    const unsub = onAuthStateChanged(firebaseAuth, (firebaseUser) => {
      if (firebaseUser) {
        initialLoad = false;
        return;
      }

      // Null emission: could be a real sign-out OR an auth-state hydration gap.
      const wasInitialEmission = initialLoad;
      initialLoad = false;

      if (isPublicPath(pathname)) return;

      (async () => {
        try {
          const res  = await fetch('/api/auth/me', { cache: 'no-store' })
          // A database/server error is not proof of logout. Preserve the cookie
          // and retry on the next navigation instead of revoking a valid session.
          if (!res.ok) return;
          const { user } = await res.json().catch(() => ({ user: null }))
          if (user) {
            // Server session still valid → keep it (hydration gap / cookie-only session).
            devAuthLog('authListener.keepSession', { path: pathname, initial: wasInitialEmission })
            return
          }
        } catch {
          // Network failure — never destroy a session because a check failed.
          return
        }
        // Server agrees there is no session: clear any stale cookie and leave.
        devAuthLog('authListener.noSession', { path: pathname, initial: wasInitialEmission })
        fetch('/api/auth/session', { method: 'DELETE' }).finally(() => {
          router.replace(getLoginPathForRoute(pathname))
        })
      })()
    })

    return unsub
  }, [pathname, router])

  return null
}
