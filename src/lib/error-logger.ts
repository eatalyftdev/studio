'use client';

/**
 * @fileOverview EataLyft Horizon — Error Logger & Message Sanitizer
 *
 * • Converts raw Firebase / SDK error codes into human-readable messages.
 * • Persists the full technical error to Firestore `server_logs` so admins
 *   can diagnose issues later without exposing them to end users.
 * • Provides a device-vibration helper for haptic error feedback.
 */

import { getFirestore, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { getApp } from 'firebase/app';
import { FIRESTORE_DATABASE_ID } from './firebase/database-id';

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Firebase / SDK error code → friendly message map                           */
/* ─────────────────────────────────────────────────────────────────────────── */

const ERROR_MAP: Record<string, string> = {
  /* ── Auth ── */
  'auth/invalid-credential':                   'Incorrect email or password.',
  'auth/user-not-found':                       'No account found with this email.',
  'auth/wrong-password':                       'Incorrect password.',
  'auth/too-many-requests':                    'Too many attempts. Please wait before trying again.',
  'auth/email-already-in-use':                 'This email address is already registered.',
  'auth/weak-password':                        'Password is too weak. Use at least 6 characters.',
  'auth/network-request-failed':               'Connection failed. Check your internet and try again.',
  'auth/user-disabled':                        'This account has been suspended. Contact support.',
  'auth/invalid-email':                        'Please enter a valid email address.',
  'auth/requires-recent-login':                'Please sign in again to continue.',
  'auth/popup-closed-by-user':                 'Sign-in was cancelled.',
  'auth/cancelled-popup-request':              'Sign-in was cancelled.',
  'auth/account-exists-with-different-credential': 'An account with this email already exists.',
  'auth/operation-not-allowed':                'This sign-in method is not enabled.',
  'auth/invalid-verification-code':            'Invalid verification code.',
  'auth/invalid-verification-id':              'Verification session expired. Please try again.',
  'auth/missing-verification-code':            'Please enter the verification code.',
  'auth/credential-already-in-use':            'This credential is already linked to another account.',
  'auth/provider-already-linked':              'This sign-in method is already connected.',
  'auth/session-cookie-expired':               'Your session has expired. Please sign in again.',
  'auth/uid-already-exists':                   'This user ID is already taken.',
  'auth/invalid-password':                     'Password must be at least 6 characters.',

  /* ── Firestore ── */
  'permission-denied':                         "You don't have permission to do that.",
  'not-found':                                 'The requested item could not be found.',
  'already-exists':                            'This record already exists.',
  'resource-exhausted':                        'Rate limit reached. Please try again shortly.',
  'failed-precondition':                       'Action cannot be completed. Please refresh and try again.',
  'unavailable':                               'Service temporarily unavailable. Please try again.',
  'deadline-exceeded':                         'Request timed out. Check your connection and try again.',
  'data-loss':                                 'Data could not be retrieved. Please contact support.',
  'unauthenticated':                           'Please sign in to continue.',
  'invalid-argument':                          'Invalid data submitted. Please check and try again.',

  /* ── Storage ── */
  'storage/unauthorized':                      'Upload permission denied.',
  'storage/canceled':                          'Upload was cancelled.',
  'storage/unknown':                           'Upload failed. Please try again.',
  'storage/quota-exceeded':                    'Storage limit reached. Contact support.',
  'storage/invalid-url':                       'Invalid file URL.',
  'storage/retry-limit-exceeded':              'Upload failed after multiple retries. Check your connection.',
  'storage/unauthenticated':                   'Please sign in to upload files.',
  'storage/object-not-found':                  'File not found.',

  /* ── Network ── */
  'ERR_NETWORK':                               'Connection failed. Check your internet and try again.',
  'ECONNREFUSED':                              'Server is unreachable. Please try again later.',
  'ETIMEDOUT':                                 'Request timed out. Please try again.',
};

/* ─────────────────────────────────────────────────────────────────────────── */
/*  sanitizeErrorMessage                                                        */
/*  Converts a raw error string (potentially containing Firebase codes) into   */
/*  a clean, user-friendly sentence. Any suffix (e.g. "— 2 attempts left")    */
/*  is preserved and appended to the friendly message.                         */
/* ─────────────────────────────────────────────────────────────────────────── */

export function sanitizeErrorMessage(raw: any): string {
  if (!raw) return 'Something went wrong. Please try again.';

  const message =
    typeof raw === 'string'
      ? raw
      : (raw?.message ?? raw?.code ?? String(raw));

  if (!message) return 'Something went wrong. Please try again.';

  // Preserve any appended human-readable suffix like "— 1 attempt remaining."
  const suffixMatch = message.match(/(—.+)$/);
  const suffix = suffixMatch ? ` ${suffixMatch[1].trim()}` : '';

  // 1. Direct map on the full message (e.g. it IS already a code)
  if (ERROR_MAP[message.trim()]) return ERROR_MAP[message.trim()] + suffix;

  // 2. Extract code from parentheses: "Firebase: Error (auth/invalid-credential)."
  const parenMatch = message.match(/\(([a-z/-]+)\)/i);
  if (parenMatch && ERROR_MAP[parenMatch[1]]) return ERROR_MAP[parenMatch[1]] + suffix;

  // 3. Partial code scan
  for (const [code, friendly] of Object.entries(ERROR_MAP)) {
    if (message.includes(code)) return friendly + suffix;
  }

  // 4. Strip Firebase boilerplate prefix and return cleaned text
  if (message.includes('Firebase:')) {
    const cleaned = message
      .replace(/Firebase:\s*/gi, '')
      .replace(/Error\s*\([^)]*\)\.\s*/g, '')
      .trim();
    if (cleaned) return cleaned;
  }

  // 5. Looks like a bare code slug — replace with generic
  if (/^[a-z-]+\/[a-z-]+$/.test(message.trim())) {
    return 'Something went wrong. Please try again.' + suffix;
  }

  // 6. Network-related heuristic
  if (/network|fetch|connection|internet/i.test(message)) {
    return 'Connection failed. Check your internet and try again.';
  }

  // 7. Return the message if it looks user-readable (no code-like chars)
  if (message.length < 200 && !/[{}[\]()<>]/.test(message)) {
    return message;
  }

  return 'Something went wrong. Please try again.' + suffix;
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  logServerError                                                              */
/*  Writes a structured error entry to Firestore `server_logs`.                */
/*  This is a fire-and-forget utility — errors here are silently discarded.    */
/* ─────────────────────────────────────────────────────────────────────────── */

export interface ServerLogEntry {
  title: string;
  userMessage: string;
  rawError: string;
  page?: string;
  level?: 'error' | 'warn' | 'info';
  extra?: Record<string, any>;
}

export async function logServerError(entry: ServerLogEntry): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    const db = getFirestore(getApp(), FIRESTORE_DATABASE_ID);
    await addDoc(collection(db, 'server_logs'), {
      title: entry.title || 'Error',
      userMessage: entry.userMessage || '',
      rawError: entry.rawError || '',
      page: entry.page || window.location.pathname,
      level: entry.level || 'error',
      status: 'open',
      userAgent: navigator.userAgent,
      timestamp: serverTimestamp(),
      extra: entry.extra ?? null,
    });
  } catch {
    /* Silently discard — never crash the app because the logger failed */
  }
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  vibrateDevice                                                               */
/*  Triggers haptic feedback where supported. No-ops silently on desktop.      */
/* ─────────────────────────────────────────────────────────────────────────── */

export function vibrateDevice(pattern: number | number[] = [200, 80, 200]): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}
