/**
 * scripts/revoke-temp-admin.ts
 *
 * Removes a temporary admin account — the other half of `seed:admin`.
 * One command; refuses to run without an explicit email so it can never
 * fire against an accidental empty argument.
 *
 * Usage:
 *   npm run revoke:admin -- temp-admin@eatalyft.cm
 *
 * What it removes (4 things — all are admin-only writes):
 *   1. Firebase Auth user record (kills password login immediately)
 *   2. custom claims (role)            → admins/*
 *   3. `admins/{uid}` document         → named `eatalyft` database
 *   4. `users/{uid}` document          → named `eatalyft` database
 *
 * Idempotent: re-running on an already-deleted account reports "not found"
 * and exits 0.
 */

import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { firestoreDatabaseId } from '../src/lib/firebase/database-id';

const target =
  process.argv[2] ?? process.env.REVOKE_ADMIN_EMAIL ?? '';

async function main() {
  if (!target || !target.includes('@')) {
    console.error('❌ Provide the admin email.');
    console.error('   npm run revoke:admin -- temp-admin@eatalyft.cm');
    process.exit(1);
  }

  const projectId   = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey  = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    console.error('❌ Missing Firebase Admin env vars.');
    console.error('   Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY in .env.local');
    process.exit(1);
  }

  const app = getApps()[0] ?? initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  const auth = getAuth(app);
  const db   = getFirestore(app, firestoreDatabaseId());

  let uid = '';
  try {
    const rec = await auth.getUserByEmail(target);
    uid = rec.uid;
    console.log(`Found Firebase Auth user → uid ${uid}`);
  } catch (err: any) {
    if (err?.code !== 'auth/user-not-found') throw err;
    console.log(`ℹ️  No Firebase Auth user for ${target} — already removed (or never created).`);
    // Auth may have been deleted first; still sweep docs if a uid was supplied.
    uid = process.env.REVOKE_ADMIN_UID ?? '';
    if (!uid) {
      console.log('   Pass REVOKE_ADMIN_UID=<uid> to sweep the Firestore docs too.');
      console.log('Done (nothing to sweep).');
      process.exit(0);
    }
  }

  // 3. Firestore docs (named database — `(default)` does not exist here).
  const deleted: string[] = [];
  for (const col of ['admins', 'users']) {
    const ref = db.collection(col).doc(uid);
    const snap = await ref.get().catch(() => null);
    if (snap?.exists) {
      await ref.delete();
      deleted.push(`${col}/${uid}`);
    }
  }

  // 2. Auth record + claims (last — keeps the docs above discoverable first).
  try {
    await auth.deleteUser(uid);
    console.log(`✅ Firebase Auth user deleted → ${target} (login now impossible)`);
  } catch (err: any) {
    if (err?.code !== 'auth/user-not-found') throw err;
    console.log(`ℹ️  Auth user already absent (${err.code}).`);
  }

  console.log(deleted.length
    ? `✅ Firestore docs deleted: ${deleted.join(', ')}`
    : 'ℹ️  No Firestore docs found for that uid.');

  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Temporary admin revoked.');
  console.log(`  Email: ${target}`);
  console.log('  ⚠️  Still clear any session cookie already issued');
  console.log('     and rotate ADMIN_SECRET/SESSION_JWT_SECRET if shared.');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

main().catch((err) => {
  console.error('❌ Revoke failed:', err.message);
  process.exit(1);
});