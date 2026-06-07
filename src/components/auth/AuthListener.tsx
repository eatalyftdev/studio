'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export function AuthListener() {
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        switch (event) {
          case 'SIGNED_IN':
            router.refresh()
            break

          case 'SIGNED_OUT':
          case 'USER_DELETED':
            router.push('/auth/login')
            break

          case 'TOKEN_REFRESHED':
            router.refresh()
            break

          case 'PASSWORD_RECOVERY':
            router.push('/auth/update-password')
            break
        }
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [router])

  return null
}
