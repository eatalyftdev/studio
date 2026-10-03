/**
 * scripts/seed-superadmin.ts
 *
 * Seeds the default super-admin account into Firebase Auth + Firestore.
 * Safe to run multiple times — uses upsert semantics.
 *
 * Usage:
 *   npm run seed:admin
 *   # or with custom credentials:
 *   SEED_ADMIN_EMAIL=you@eatalyft.cm SEED_ADMIN_PASSWORD=YourPass! npm run seed:admin
 *
 * Required env vars (from .env.local or shell):
 *   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 */

import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import { randomBytes } from 'node:crypto';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { firestoreDatabaseId } from '../src/lib/firebase/database-id';

/**
 * ⚠️  PASSWORD POLICY (was: hardcoded 'Eatalyft@2025!' fallback)
 * A committed default password is a public credential — anyone with repo read
 * access could sign in as super_admin on any deployment that ran the old
 * script. The password must now be EXPLICIT, or a strong random one is
 * generated and printed once. There is deliberately no default.
 */
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@eatalyft.cm';
const ADMIN_PASSWORD =
  process.env.SEED_ADMIN_PASSWORD ?? `El!${randomBytes(15).toString('base64url')}9`;
const GENERATED_PASSWORD = !process.env.SEED_ADMIN_PASSWORD;
const ADMIN_NAME = 'Super Admin';

async function main() {
  const projectId   = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey  = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    console.error('❌ Missing Firebase Admin env vars.');
    console.error('   Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY in .env.local');
    process.exit(1);
  }

  // Initialize the app ONCE, then pass it explicitly — `getFirestore()` has no
  // `(databaseId)` overload: only `(app?, databaseId?)`.
  let app = getApps()[0];
  if (!app) {
    app = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }

  const auth = getAuth(app);
  // ⚠️  MUST pass the named database. `getFirestore()` alone targets
  // `(default)`, which does not exist on this project — the write would fail
  // (NOT_FOUND) or land where the app never reads.
  const db = getFirestore(app, firestoreDatabaseId());
  console.log(`ℹ️  Firestore database: ${firestoreDatabaseId()}`);

  let uid: string;
  let existed = true;

  try {
    const existing = await auth.getUserByEmail(ADMIN_EMAIL);
    uid = existing.uid;
  } catch (err: any) {
    if (err?.code !== 'auth/user-not-found') throw err; // real failure — don't misreport
    const newUser = await auth.createUser({
      email:         ADMIN_EMAIL,
      password:      ADMIN_PASSWORD,
      displayName:   ADMIN_NAME,
      emailVerified: true,
    });
    uid = newUser.uid;
    existed = false;
    console.log(`✅ Firebase Auth user created (uid: ${uid})`);
  }

  if (existed) {
    // The printed password must actually work — reset it on the existing user
    // too, otherwise the script reports credentials that were never applied.
    await auth.updateUser(uid, { password: ADMIN_PASSWORD, emailVerified: true });
    console.log(`ℹ️  Firebase Auth user already exists (uid: ${uid}) — password reset to the value below`);
  }

  await auth.setCustomUserClaims(uid, { role: 'super_admin', isSuperAdmin: true });
  console.log('✅ Custom claims set: { role: "super_admin", isSuperAdmin: true }');

  const adminDoc = {
    id:                uid,
    email:             ADMIN_EMAIL,
    displayName:       ADMIN_NAME,
    role:              'super_admin',
    permissions:       ['*'],
    isSuperAdmin:      true,
    mustChangePassword: true,
    isActive:          true,
    createdAt:         Timestamp.now(),
    updatedAt:         Timestamp.now(),
  };

  await db.collection('admins').doc(uid).set(adminDoc, { merge: true });
  await db.collection('users').doc(uid).set({
    uid,
    id:            uid,
    email:         ADMIN_EMAIL,
    displayName:   ADMIN_NAME,
    role:          'admin',
    mustChangePassword: true,
    isActive:      true,
  }, { merge: true });

  // Print the database actually used, not a hardcoded name — this message
  // previously claimed "named `eatalyft` database" while writing to
  // `(default)`, which is exactly the sort of stale claim that hides a
  // wrong-database bug during incident triage.
  console.log(`✅ Firestore admin + users records upserted (database: \`${firestoreDatabaseId()}\`)`);
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Superadmin seeded successfully!');
  console.log(`  Email:    ${ADMIN_EMAIL}`);
  console.log(`  Password: ${ADMIN_PASSWORD}`);
  if (GENERATED_PASSWORD) {
    console.log('  ℹ️  This password was GENERATED (SEED_ADMIN_PASSWORD was not set).');
    console.log('     Copy it now — it will not be shown again.');
  } else {
    console.log('  ⚠️  Change this password immediately after first login!');
  }
  console.log('  ↳ mustChangePassword=true → you will be forced to /admin/change-password on first login.');
  console.log('  ↳ To revoke: npm run revoke:admin -- ' + ADMIN_EMAIL);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

main().catch((err) => {
  console.error('❌ Seed failed:', err.message);
  process.exit(1);
});
