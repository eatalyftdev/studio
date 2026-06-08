'use client';

/**
 * Non-blocking auth helpers — Firebase Auth only.
 * These are fire-and-forget helpers used by some legacy callers.
 * Auth is now handled by useLogin / useSignup hooks.
 */
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';

/** Initiate email/password sign-in (non-blocking, fire-and-forget). */
export function initiateEmailSignIn(_authInstance: any, email: string, password: string): void {
  signInWithEmailAndPassword(firebaseAuth, email, password).catch(() => {});
}

/** Initiate email/password sign-up (non-blocking, fire-and-forget). */
export function initiateEmailSignUp(_authInstance: any, email: string, password: string): void {
  createUserWithEmailAndPassword(firebaseAuth, email, password).catch(() => {});
}

/** Anonymous sign-in is not supported — no-op. */
export function initiateAnonymousSignIn(_authInstance: any): void {
  console.warn('[Auth] Anonymous sign-in is not available.');
}
