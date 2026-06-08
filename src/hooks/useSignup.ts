'use client'

import { useState }                              from 'react'
import { useRouter }                             from 'next/navigation'
import {
  createUserWithEmailAndPassword,
  updateProfile,
  getIdToken,
  signOut as fbSignOut,
}                                                from 'firebase/auth'
import { firebaseAuth }                          from '@/lib/firebase/client'
import { getDashboard }                          from '@/lib/auth/config'

interface SignupData {
  email:       string
  password:    string
  displayName: string
  phone?:      string
  role?:       string
}

export function useSignup() {
  const router  = useRouter()
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const signup = async (data: SignupData) => {
    setLoading(true)
    setError(null)

    try {
      const cred = await createUserWithEmailAndPassword(
        firebaseAuth,
        data.email.trim().toLowerCase(),
        data.password
      )

      await updateProfile(cred.user, { displayName: data.displayName.trim() })

      await fetch('/api/auth/set-role', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          uid:         cred.user.uid,
          role:        data.role ?? 'customer',
          phone:       data.phone ?? null,
          displayName: data.displayName.trim(),
        }),
      })

      await cred.user.getIdToken(true)
      const idToken = await getIdToken(cred.user, true)

      const res = await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken }),
      })

      if (!res.ok) {
        setError('Account created but login failed — please sign in manually')
        router.replace('/login')
        return
      }

      const { role } = await res.json()
      router.replace(getDashboard(role))

    } catch (err: any) {
      await fbSignOut(firebaseAuth).catch(() => {})
      const code = err?.code ?? ''
      setError(
        code === 'auth/email-already-in-use'
          ? 'An account with this email already exists'
          : code === 'auth/weak-password'
          ? 'Password must be at least 6 characters'
          : code === 'auth/invalid-email'
          ? 'Invalid email address'
          : 'Sign up failed — please try again'
      )
    } finally {
      setLoading(false)
    }
  }

  return { signup, loading, error, setError }
}
