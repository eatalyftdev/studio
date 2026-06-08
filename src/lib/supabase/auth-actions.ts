'use server'

/**
 * Auth server actions — Firebase Auth only.
 * Supabase is used for data only; never call supabase.auth.* from here.
 */
import { redirect } from 'next/navigation'
import { getDashboardForRole, getLoginForRole } from '@/lib/auth/config'

/**
 * signInWithEmail is now handled client-side via useLogin hook.
 * This stub exists for backward compatibility with any server-action callers.
 */
export async function signInWithEmail(_email: string, _password: string) {
  return { error: 'Use the useLogin() hook for client-side sign-in.' }
}

/**
 * signUpWithEmail is now handled client-side via useSignup hook.
 * This stub exists for backward compatibility.
 */
export async function signUpWithEmail(
  _email: string,
  _password: string,
  _displayName: string,
  _role: string = 'customer'
) {
  return { error: 'Use the useSignup() hook for client-side sign-up.' }
}

export async function signOut(currentPath?: string) {
  redirect(getLoginForRole('customer'))
}

/**
 * getServerUser is now in src/lib/auth/getServerUser.ts
 * Re-export here for backward compatibility.
 */
export { getServerUser } from '@/lib/auth/getServerUser'
