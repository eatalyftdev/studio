/**
 * EataLyft Custom UID Generator
 *
 * Generates human-readable, collision-free document IDs using an atomic
 * Firestore counter stored at /counters/sequences.
 *
 * Format: EL-{PREFIX}-{YYYYMMDD}-{0001}
 * Examples:
 *   EL-DRV-20260506-0001  (Driver)
 *   EL-CST-20260506-0042  (Customer)
 *   EL-TXN-20260506-0007  (Transaction)
 *
 * Usage (client-side, uses the client Firestore instance):
 *   import { generateUID } from '@/lib/uid-generator';
 *   const uid = await generateUID(db, 'driver');
 *
 * Usage (server-side / Admin SDK):
 *   import { generateUIDAdmin } from '@/lib/uid-generator';
 *   const uid = await generateUIDAdmin(adminDb, 'driver');
 */

import { runTransaction, doc, getDoc } from 'firebase/firestore';
import type { Firestore } from '@firebase/firestore';

// ─── Role → prefix mapping ────────────────────────────────────────────────────

export type UIDRole =
  | 'driver'
  | 'handyman'
  | 'dispatcher'
  | 'sub_agent'
  | 'accountant'
  | 'agency'
  | 'customer'
  | 'admin'
  | 'transaction'
  | 'order'
  | 'ride'
  | 'delivery';

const PREFIX_MAP: Record<UIDRole, string> = {
  driver:      'DRV',
  handyman:    'HMN',
  dispatcher:  'DSP',
  sub_agent:   'SAG',
  accountant:  'ACC',
  agency:      'AGN',
  customer:    'CST',
  admin:       'ADM',
  transaction: 'TXN',
  order:       'ORD',
  ride:        'RDE',
  delivery:    'DLV',
};

// ─── Date helper ─────────────────────────────────────────────────────────────

function datePart(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

// ─── Client-side generator (uses client Firestore SDK) ───────────────────────

/**
 * generateUID — client-side, uses Firestore runTransaction.
 * Safe for use in browser components and Next.js Client Components.
 */
export async function generateUID(db: Firestore, role: UIDRole): Promise<string> {
  const prefix = PREFIX_MAP[role];
  if (!prefix) throw new Error(`Unknown UID role: "${role}"`);

  const counterRef = doc(db, 'counters', 'sequences');
  let seq: number;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists() ? (snap.data()[prefix] ?? 0) : 0;
    seq = current + 1;
    tx.set(counterRef, { [prefix]: seq }, { merge: true });
  });

  const seqPart = String(seq!).padStart(4, '0');
  return `EL-${prefix}-${datePart()}-${seqPart}`;
}

// ─── Server-side generator (Admin SDK) ───────────────────────────────────────

/**
 * generateUIDAdmin — server-side, uses the Firestore Admin SDK.
 * Use in Next.js Server Actions, API Routes, and Cloud Functions.
 *
 * @param adminDb  Firestore instance from firebase-admin
 * @param role     One of the UIDRole values
 */
export async function generateUIDAdmin(
  adminDb: FirebaseFirestore.Firestore,
  role: UIDRole,
): Promise<string> {
  const prefix = PREFIX_MAP[role];
  if (!prefix) throw new Error(`Unknown UID role: "${role}"`);

  const counterRef = adminDb.doc('counters/sequences');
  let seq: number = 1;

  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists ? (snap.data()?.[prefix] ?? 0) : 0;
    seq = current + 1;
    tx.set(counterRef, { [prefix]: seq }, { merge: true });
  });

  const seqPart = String(seq).padStart(4, '0');
  return `EL-${prefix}-${datePart()}-${seqPart}`;
}

// ─── Auth index helpers ───────────────────────────────────────────────────────

export type AuthIndexEntry = {
  auth_uid:    string;
  custom_uid:  string;
  role:        UIDRole;
  collection:  string;
  status:      'active' | 'suspended';
};

/** The Firestore collection each role's profile lives in. */
export const ROLE_COLLECTION: Record<UIDRole, string> = {
  driver:      'drivers',
  handyman:    'handymen',
  dispatcher:  'dispatchers',
  sub_agent:   'sub_agents',
  accountant:  'accountants',
  agency:      'agencies',
  customer:    'customers',
  admin:       'admins',
  transaction: 'transactions',
  order:       'orders',
  ride:        'rides',
  delivery:    'deliveries',
};

/** Dashboard route for each role (used after login). */
export const ROLE_DASHBOARD: Record<string, string> = {
  admin:       '/admin/dashboard',
  driver:      '/driver/dashboard',
  handyman:    '/handyman/dashboard',
  dispatcher:  '/dispatch/dashboard',
  sub_agent:   '/agent/dashboard',
  agency:      '/agency/dashboard',
  accountant:  '/admin/dashboard',
  customer:    '/dashboard',
};

/**
 * writeAuthIndex — client-side helper to write the /auth_index/{auth_uid} doc.
 * Called immediately after creating the role document so login lookups work.
 */
export async function writeAuthIndex(
  db: Firestore,
  entry: AuthIndexEntry,
): Promise<void> {
  const { setDoc, doc: fsDoc } = await import('firebase/firestore');
  await setDoc(fsDoc(db, 'auth_index', entry.auth_uid), entry);
}

/**
 * writeAuthIndexAdmin — server-side version using the Admin SDK.
 */
export async function writeAuthIndexAdmin(
  adminDb: FirebaseFirestore.Firestore,
  entry: AuthIndexEntry,
): Promise<void> {
  await adminDb.doc(`auth_index/${entry.auth_uid}`).set(entry);
}

/**
 * lookupAuthIndex — resolves a Firebase Auth UID to its role profile.
 * Used on the client to route users to the correct dashboard after login.
 */
export async function lookupAuthIndex(
  db: Firestore,
  authUid: string,
): Promise<AuthIndexEntry | null> {
  const snap = await getDoc(doc(db, 'auth_index', authUid));
  if (!snap.exists()) return null;
  return snap.data() as AuthIndexEntry;
}
