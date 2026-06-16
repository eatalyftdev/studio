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

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const ADMIN_EMAIL    = process.env.SEED_ADMIN_EMAIL    ?? 'admin@eatalyft.cm';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'Eatalyft@2025!';
const ADMIN_NAME     = 'Super Admin';

async function main() {
  const projectId   = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey  = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    console.error('❌ Missing Firebase Admin env vars.');
    console.error('   Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY in .env.local');
    process.exit(1);
  }

  if (!getApps().length) {
    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }

  const auth = getAuth();
  const db   = getFirestore();

  let uid: string;

  try {
    const existing = await auth.getUserByEmail(ADMIN_EMAIL);
    uid = existing.uid;
    console.log(`ℹ️  Firebase Auth user already exists (uid: ${uid})`);
  } catch (err: any) {
    if (err.code === 'auth/user-not-found') {
      const newUser = await auth.createUser({
        email:         ADMIN_EMAIL,
        password:      ADMIN_PASSWORD,
        displayName:   ADMIN_NAME,
        emailVerified: true,
      });
      uid = newUser.uid;
      console.log(`✅ Firebase Auth user created (uid: ${uid})`);
    } else {
      throw err;
    }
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

  console.log('✅ Firestore admin + users records upserted');
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Superadmin seeded successfully!');
  console.log(`  Email:    ${ADMIN_EMAIL}`);
  console.log(`  Password: ${ADMIN_PASSWORD}`);
  console.log('  ⚠️  Change this password immediately after first login!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

main().catch((err) => {
  console.error('❌ Seed failed:', err.message);
  process.exit(1);
});
