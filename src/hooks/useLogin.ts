'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  getIdToken,
} from 'firebase/auth'
import { firebaseAuth, getFirebaseMessaging }   from '@/lib/firebase/client'
import { getDashboardForRole, getLoginForRole }  from '@/lib/auth/config'
import { safeRedirectTarget } from '@/lib/auth/password'

interface UseLoginOptions {
  /** Roles permitted on this portal. Empty = any role allowed. */
  allowedRoles?: string[]
  /**
   * Post-login target (middleware `?redirect=<path>` preservation).
   * Same-origin path only — validated by safeRedirectTarget; falls back to
   * the role dashboard when absent/invalid.
   */
  redirectTo?: string | null
}

export function useLogin(options: UseLoginOptions = {}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const login = async (email: string, password: string) => {
    setLoading(true)
    setError(null)

    try {
      // 1 — Firebase sign-in (validates credentials)
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        email.trim().toLowerCase(),
        password
      )

      // 2 — Force token refresh to get latest custom claims (role)
      const idToken = await getIdToken(credential.user, true)

      // 3 — Get FCM token for push notifications (non-blocking)
      let fcmToken: string | null = null
      try {
        const { getToken } = await import('firebase/messaging')
        const messaging = await getFirebaseMessaging()
        if (messaging) {
          fcmToken = await getToken(messaging, {
            vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
          })
        }
      } catch {
        // FCM not available — login still proceeds
      }

      // Always persist the session (30 days) so users stay logged in
      if (typeof window !== 'undefined') {
        localStorage.setItem('eatalyft_remember_me', '1');
      }

      const res = await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken, fcmToken, rememberMe: true }),
      })

      if (!res.ok) {
        await firebaseSignOut(firebaseAuth)
        const body = await res.json().catch(() => ({}))
        setError(body.detail || 'Session creation failed — please try again.')
        return
      }

      const { role, mustChangePassword } = await res.json()

      // 3 — Portal role gate
      if (options.allowedRoles?.length && !options.allowedRoles.includes(role)) {
        await firebaseSignOut(firebaseAuth)
        await fetch('/api/auth/session', { method: 'DELETE' })
        setError('You do not have access to this portal.')
        return
      }

      // 4 — must_change_password gate
      if (mustChangePassword) {
        router.replace('/admin/change-password')
        return
      }

      // 4b — Push token lifecycle (Phase 2, non-blocking): register the FCM
      // token with the notify store + subscribe Web Push if already permitted.
      // Never prompts — PromptManager (Phase 5) owns permission UX.
      if (fcmToken) {
        fetch('/api/notifications/tokens', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ platform: 'web', kind: 'fcm', token: fcmToken, app: 'pwa' }),
        }).catch(() => {});
      }
      import('@/lib/push-web').then((m) => m.ensureWebpushSubscription()).catch(() => {});

      // 4c — Engagement signal for PromptManager (install prompt eligibility).
      import('@/components/prompts/PromptManager').then((m) => m.markEngaged()).catch(() => {});

      // 5 — Navigate: preserved ?redirect= target wins, else role dashboard.
      // The __eatalyft_session HTTP-only cookie is now set.
      // Middleware reads it on every request — no redirect loop possible.
      router.replace(safeRedirectTarget(options.redirectTo) ?? getDashboardForRole(role))

    } catch (err: any) {
      const code = err?.code as string | undefined
      setError(
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password'     ||
        code === 'auth/user-not-found'
          ? 'Incorrect email or password.'
          : code === 'auth/too-many-requests'
          ? 'Too many attempts — please try again later.'
          : code === 'auth/user-disabled'
          ? 'Account suspended — please contact support.'
          : code === 'auth/network-request-failed'
          ? 'Network error — check your connection and try again.'
          : 'Login failed — please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  const logout = async (currentRole?: string) => {
    try {
      await firebaseSignOut(firebaseAuth)
    } catch {}
    // Revoke push subscriptions before the session dies (needs the cookie).
    try {
      const m = await import('@/lib/push-web');
      await m.revokeWebpushSubscriptions();
    } catch {}
    await fetch('/api/auth/session', { method: 'DELETE' })
    // /login does not exist (308 → /user/login); never send users there.
    router.replace(currentRole ? getLoginForRole(currentRole) : '/user/login')
  }

  return { login, logout, loading, error, setError }
}
