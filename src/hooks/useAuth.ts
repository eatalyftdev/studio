'use client'

import { useEffect, useState } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { firebaseAuth } from '@/lib/firebase/client'

export type AppRole =
  | 'superadmin'
  | 'admin'
  | 'vendor'
  | 'driver'
  | 'agent'
  | 'dispatch'
  | 'accountant'
  | 'influencer'
  | 'creator'
  | 'handyman'
  | 'nanny'
  | 'maid'
  | 'hotel'
  | 'agency_owner'
  | 'sub_agent'
  | 'customer'

interface AuthState {
  user: User | null
  /** Kept for interface compatibility — always null (Firebase has no session object). */
  session: null
  role: AppRole | null
  status: string | null
  mustChangePassword: boolean
  isLoading: boolean
  isAuthenticated: boolean
}

const INITIAL: AuthState = {
  user: null,
  session: null,
  role: null,
  status: null,
  mustChangePassword: false,
  isLoading: true,
  isAuthenticated: false,
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(INITIAL)

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      if (!user) {
        setState({ ...INITIAL, isLoading: false })
        return
      }

      try {
        // Custom claims live in the ID token result
        const result = await user.getIdTokenResult()
        const claims = result.claims as Record<string, unknown>

        setState({
          user,
          session: null,
          role: (claims.role as AppRole) ?? null,
          status: (claims.status as string) ?? null,
          mustChangePassword: claims.must_change_password === true,
          isLoading: false,
          isAuthenticated: true,
        })
      } catch {
        // Token fetch failed — treat as unauthenticated
        setState({ ...INITIAL, isLoading: false })
      }
    })

    return unsub
  }, [])

  return state
}
