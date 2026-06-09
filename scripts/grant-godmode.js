/**
 * One-time script: grant superadmin + god-mode to admin@eatalyft.cm
 * Run: node scripts/grant-godmode.js
 */
'use strict';

require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });

const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getAuth }      = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const TARGET_EMAIL = 'admin@eatalyft.cm';
const TARGET_ROLE  = 'superadmin';

// ── Init ──────────────────────────────────────────────────────────────────────
function initAdmin() {
  if (getApps().length) return getApps()[0];

  const projectId   = process.env.FB_PROJECT_ID   || process.env.FIREBASE_PROJECT_ID   || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
  let   privateKey  = process.env.FB_PRIVATE_KEY  || process.env.FIREBASE_PRIVATE_KEY;

  if (projectId && clientEmail && privateKey) {
    privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();
    return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }

  const jsonKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (jsonKey) {
    return initializeApp({ credential: cert(JSON.parse(jsonKey)) });
  }

  throw new Error('No Firebase Admin credentials found in environment variables.');
}

async function main() {
  const app  = initAdmin();
  const auth = getAuth(app);
  const db   = getFirestore(app);

  // 1. Resolve Firebase user
  console.log(`\n🔍  Looking up ${TARGET_EMAIL} …`);
  let fbUser;
  try {
    fbUser = await auth.getUserByEmail(TARGET_EMAIL);
  } catch (e) {
    console.error('✗  Firebase user not found:', e.message);
    process.exit(1);
  }

  const { uid, email, displayName } = fbUser;
  console.log(`✓  Found: uid=${uid}  name=${displayName || '(none)'}`);

  // 2. Set custom claims — role: 'superadmin', isSuperAdmin: true
  const existingClaims = fbUser.customClaims || {};
  const newClaims = {
    ...existingClaims,
    role:        TARGET_ROLE,
    isSuperAdmin: true,
  };
  await auth.setCustomUserClaims(uid, newClaims);
  console.log(`✓  Custom claims set:`, newClaims);

  // 3. Upsert admins/{uid} in Firestore with god-mode permissions
  const adminRef = db.collection('admins').doc(uid);
  const now      = new Date();

  await adminRef.set({
    uid,
    email,
    displayName:  displayName || null,
    role:         TARGET_ROLE,
    isSuperAdmin: true,
    permissions:  ['*'],           // wildcard = access to everything
    status:       'active',
    updatedAt:    now,
  }, { merge: true });

  // ensure createdAt is only set once
  const snap = await adminRef.get();
  if (!snap.data()?.createdAt) {
    await adminRef.update({ createdAt: now });
  }
  console.log(`✓  Firestore admins/${uid} upserted (role='${TARGET_ROLE}', permissions=['*'])`);

  // 4. Also mirror role in users/{uid} if the doc exists
  const userRef  = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (userSnap.exists) {
    await userRef.update({ role: TARGET_ROLE, isSuperAdmin: true, updatedAt: now });
    console.log(`✓  users/${uid} role updated`);
  }

  console.log(`\n✅  Done! ${email} is now SUPERADMIN with god-mode permissions.`);
  console.log(`   The user must sign out and sign back in for the new token claims to take effect.\n`);

  process.exit(0);
}

main().catch(err => {
  console.error('\n✗  Script failed:', err.message);
  process.exit(1);
});
