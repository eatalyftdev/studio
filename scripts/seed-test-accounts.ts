/**
 * scripts/seed-test-accounts.ts
 *
 * Seeds one Firebase Auth test account per role for `scripts/role-walk.mjs`,
 * then upserts the credentials into the gitignored `.env.test`.
 *
 * For each role it writes ALL of the following so every guard style passes:
 *   1. A Firebase Auth user (emailVerified, no forced password change).
 *   2. A custom `role` claim (satisfies `resolveUserRole` + AppInitializer).
 *   3. A `users/{uid}` doc with `role` (satisfies dispatch/creator/user guards
 *      that read the users doc directly, ignoring the claim).
 *   4. A role-collection doc with the correct status field where the layout
 *      checks it (`status:`active`` or `accountStatus:`active``).
 *
 * SAFE by design:
 *   - Emails are namespaced `walk+<role>@eatalyft.cm` (test-only).
 *   - The shared password is read from SEED_TEST_PASSWORD or generated once,
 *     written ONLY to `.env.test` (gitignored) — never printed to stdout.
 *   - Idempotent: re-running resets passwords and upserts docs.
 *   - Targets the Firebase project in `.env.local`. Run against a TEST project.
 *
 * Usage:
 *   npx tsx scripts/seed-test-accounts.ts
 *   # or with an explicit shared password:
 *   SEED_TEST_PASSWORD='...' npx tsx scripts/seed-test-accounts.ts
 *
 * Required env vars (from .env.local or shell):
 *   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 */

import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { firestoreDatabaseId } from '../src/lib/firebase/database-id';

const EMAIL_DOMAIN = 'eatalyft.cm';

interface SeedRole {
  key: string;
  name: string;
  claim: string;
  collection?: string;
  extra?: Record<string, unknown>;
}

const SEED_ROLES: SeedRole[] = [
  { key: 'admin', name: 'Walk Admin', claim: 'admin', collection: 'admins',
    extra: { role: 'admin', status: 'active', permissions: ['*'], isActive: true } },
  { key: 'agent', name: 'Walk Agent', claim: 'agent', collection: 'delivery_agents',
    extra: { role: 'agent', accountStatus: 'active', status: 'active' } },
  { key: 'bus_operator', name: 'Walk Bus Operator', claim: 'agency_manager', collection: 'agencies',
    extra: { role: 'agency_manager', status: 'active' } },
  { key: 'customer', name: 'Walk Customer', claim: 'customer' },
  { key: 'dispatch', name: 'Walk Dispatch', claim: 'dispatch', collection: 'dispatch',
    extra: { role: 'dispatch', status: 'active' } },
  { key: 'driver', name: 'Walk Driver', claim: 'driver', collection: 'drivers',
    extra: { role: 'driver', accountStatus: 'active', status: 'active' } },
  { key: 'handyman', name: 'Walk Handyman', claim: 'handyman', collection: 'handymen',
    extra: { role: 'handyman', status: 'active' } },
  { key: 'hotel', name: 'Walk Hotel', claim: 'hotel_manager', collection: 'hotel_managers',
    extra: { role: 'hotel_manager', status: 'active' } },
  { key: 'ledger', name: 'Walk Accountant', claim: 'accountant', collection: 'accountants',
    extra: { role: 'accountant', status: 'active' } },
  { key: 'nanny', name: 'Walk Nanny', claim: 'nanny', collection: 'nannies',
    extra: { role: 'nanny', status: 'active' } },
  { key: 'owner', name: 'Walk Owner', claim: 'realtor', collection: 'realtors',
    extra: { role: 'realtor', status: 'active' } },
  { key: 'realtor', name: 'Walk Realtor', claim: 'realtor', collection: 'realtors',
    extra: { role: 'realtor', status: 'active' } },
  { key: 'station', name: 'Walk Station', claim: 'sub_agent', collection: 'sub_agents',
    extra: { role: 'sub_agent', status: 'active' } },
  { key: 'staff', name: 'Walk Staff', claim: 'staff', collection: 'staff',
    extra: { role: 'staff', status: 'active' } },
  { key: 'vendor', name: 'Walk Vendor', claim: 'vendor', collection: 'vendors',
    extra: { role: 'vendor', status: 'active', business_type: 'restaurant' } },
  { key: 'store', name: 'Walk Store', claim: 'vendor', collection: 'vendors',
    extra: { role: 'vendor', status: 'active', business_type: 'ecommerce' } },
];

function envKey(key: string): { emailVar: string; passVar: string } {
  const norm = key.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  return { emailVar: `ROLE_${norm}_EMAIL`, passVar: `ROLE_${norm}_PASSWORD` };
}

function resolveSharedPassword(): string {
  const fromEnv = process.env.SEED_TEST_PASSWORD?.trim();
  if (fromEnv) return fromEnv;
  return `Eatalyft!${randomBytes(15).toString('base64url')}`;
}

function upsertEnvTest(password: string): void {
  const path = '.env.test';
  const lines = existsSync(path) ? readFileSync(path, 'utf8').split(/\r?\n/) : [];
  for (const r of SEED_ROLES) {
    const { emailVar, passVar } = envKey(r.key);
    const email = `walk+${r.key}@${EMAIL_DOMAIN}`;
    for (const [k, v] of [[emailVar, email], [passVar, password]] as const) {
      const idx = lines.findIndex((l) => { const eq = l.indexOf(String.fromCharCode(61)); return eq > 0 && l.slice(0, eq).trim() === k; });
      if (idx >= 0) lines[idx] = `${k}=${v}`;
      else lines.push(`${k}=${v}`);
    }
  }
  writeFileSync(path, lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', 'utf8');
}

async function main(): Promise<void> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (privateKey) privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();

  if (!projectId || !clientEmail || !privateKey) {
    console.error('Missing Firebase Admin env vars (FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY).');
    process.exit(1);
  }

  let app: App = getApps()[0] as App;
  if (!app) app = initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  const auth = getAuth(app);
  const db = getFirestore(app, firestoreDatabaseId());
  const password = resolveSharedPassword();

  console.log(`Seeding ${SEED_ROLES.length} walk test account(s) into ${projectId} (Firestore: ${firestoreDatabaseId()}).\n`);

  for (const r of SEED_ROLES) {
    const email = `walk+${r.key}@${EMAIL_DOMAIN}`;
    let uid: string;
    let existed = true;
    try {
      const existing = await auth.getUserByEmail(email);
      uid = existing.uid;
    } catch (err: any) {
      if (err?.code !== 'auth/user-not-found') throw err;
      const created = await auth.createUser({ email, password, displayName: r.name, emailVerified: true });
      uid = created.uid;
      existed = false;
    }
    if (existed) await auth.updateUser(uid, { password, emailVerified: true, disabled: false });
    await auth.setCustomUserClaims(uid, { role: r.claim });

    const now = Timestamp.now();
    await db.collection('users').doc(uid).set({
      uid, id: uid, email, displayName: r.name, role: r.claim,
      emailVerified: true, isActive: true, mustChangePassword: false, updatedAt: now,
    }, { merge: true });

    if (r.collection) {
      await db.collection(r.collection).doc(uid).set({
        id: uid, uid, email, displayName: r.name, createdAt: now, updatedAt: now, ...r.extra,
      }, { merge: true });
    }

    console.log(`  ok ${r.key.padEnd(13)} claim=${r.claim.padEnd(14)} ${r.collection ? 'col=' + r.collection.padEnd(16) : '(users only)'} ${existed ? 'reset' : 'created'}`);
  }

  upsertEnvTest(password);
  console.log('\nDone. Credentials upserted into .env.test (gitignored) - password not shown.');
  console.log('Next: run "npm run dev" in one terminal, then "node scripts/role-walk.mjs".');
  console.log('Note: store was NOT seeded (no login/dashboard route exists).');
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
