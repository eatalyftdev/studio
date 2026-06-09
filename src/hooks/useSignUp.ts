'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { firebaseAuth }         from '@/lib/firebase/client'
import { getFCMToken }          from '@/lib/firebase/fcm'
import { getDashboardForRole }  from '@/lib/auth/roles'

interface SignUpData {
  email:       string
  password:    string
  displayName: string
  phone?:      string
  role?:       string
}

export function useSignUp() {
  const router  = useRouter()
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const signUp = async (data: SignUpData) => {
    setLoading(true)
    setError(null)
    const role = data.role ?? 'customer'

    try {
      const credential = await createUserWithEmailAndPassword(
        firebaseAuth,
        data.email.trim().toLowerCase(),
        data.password,
      )

      await updateProfile(credential.user, { displayName: data.displayName })

      const idToken  = await credential.user.getIdToken(true)
      const fcmToken = await getFCMToken().catch(() => null)

      const res = await fetch('/api/auth/session', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken, fcmToken }),
      })

      if (!res.ok) {
        await credential.user.delete()
        setError('Account creation failed. Please try again.')
        return
      }

      router.replace(getDashboardForRole(role))
    } catch (err: any) {
      const code = err?.code ?? ''
      setError(
        code.includes('email-already-in-use')
          ? 'An account with this email already exists.'
          : code.includes('weak-password')
          ? 'Password must be at least 6 characters.'
          : code.includes('invalid-email')
          ? 'Invalid email address.'
          : 'Sign up failed. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return { signUp, loading, error, setError }
}
