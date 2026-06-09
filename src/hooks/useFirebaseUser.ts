'use client'

import { useEffect, useState } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { firebaseAuth } from '@/lib/firebase/client'

export function useFirebaseUser() {
  const [user,    setUser]    = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [role,    setRole]    = useState<string | null>(null)

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (u) => {
      if (u) {
        try {
          const tokenResult = await u.getIdTokenResult()
          setRole((tokenResult.claims.role as string) ?? 'customer')
        } catch {
          setRole('customer')
        }
      } else {
        setRole(null)
      }
      setUser(u)
      setLoading(false)
    })
    return unsub
  }, [])

  return { user, role, loading, isLoggedIn: !!user }
}
