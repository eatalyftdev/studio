'use client';

import { supabase } from '@/lib/supabase/client';

/** Initiate email/password sign-in (non-blocking via Supabase). */
export function initiateEmailSignIn(_authInstance: any, email: string, password: string): void {
  supabase.auth.signInWithPassword({ email, password }).catch(() => {});
}

/** Initiate email/password sign-up (non-blocking via Supabase). */
export function initiateEmailSignUp(_authInstance: any, email: string, password: string): void {
  supabase.auth.signUp({ email, password }).catch(() => {});
}

/** Anonymous sign-in is not supported in Supabase by default — no-op. */
export function initiateAnonymousSignIn(_authInstance: any): void {
  console.warn('[Auth] Anonymous sign-in is not available with Supabase.');
}
