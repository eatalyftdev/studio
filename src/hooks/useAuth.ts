'use client'

import { useEffect, useState } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'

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
  session: Session | null
  role: AppRole | null
  status: string | null
  mustChangePassword: boolean
  isLoading: boolean
  isAuthenticated: boolean
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    role: null,
    status: null,
    mustChangePassword: false,
    isLoading: true,
    isAuthenticated: false,
  })

  useEffect(() => {
    const supabase = createClient()

    supabase.auth.getSession().then(({ data: { session } }) => {
      const user = session?.user ?? null
      setState({
        user,
        session,
        role: (user?.app_metadata?.role as AppRole) ?? null,
        status: user?.app_metadata?.status ?? null,
        mustChangePassword: user?.app_metadata?.must_change_password ?? false,
        isLoading: false,
        isAuthenticated: !!user,
      })
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user ?? null
        setState({
          user,
          session,
          role: (user?.app_metadata?.role as AppRole) ?? null,
          status: user?.app_metadata?.status ?? null,
          mustChangePassword: user?.app_metadata?.must_change_password ?? false,
          isLoading: false,
          isAuthenticated: !!user,
        })
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  return state
}
