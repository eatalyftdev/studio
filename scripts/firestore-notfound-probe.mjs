/**
 * Firestore NOT_FOUND probe (STAGING ONLY — never production).
 *
 * Calls real Firestore through the SAME accessors the app uses
 * (getAdminFirestore → getFirestore(app, firestoreDatabaseId())) and
 * reports which paths return NOT_FOUND (gRPC code 5) vs OK vs denied.
 *
 * Safety rails (hard-fail, non-zero exit, no writes performed):
 *   1. Refuses when NODE_ENV=production.
 *   2. Refuses when the resolved project id is the production project
 *      (studio-5970129460-290fb) — staging must use its own project.
 *   3. Refuses when the effective database id is not `(default)` — a named
 *      database on the wrong project was the original NOT_FOUND root cause.
 *   4. Read-only: get() calls only, no sets/updates/deletes.
 *
 * Required env (staging service account):
 *   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 *   (or FIREBASE_SERVICE_ACCOUNT_KEY), optionally FIREBASE_DATABASE_ID.
 *
 * Usage:
 *   STAGING=1 npx tsx scripts/firestore-notfound-probe.mjs
 */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const PROD_PROJECT_ID = 'studio-5970129460-290fb';
const CANONICAL_DB_ID = '(default)';

function fail(reason) {
  console.error(`[probe] REFUSED: ${reason}`);
  process.exit(2);
}

if (process.env.NODE_ENV === 'production') {
  fail('NODE_ENV=production. This probe is staging-only.');
}

const projectId = process.env.FIREBASE_PROJECT_ID || '';
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL || '';
let privateKey = process.env.FIREBASE_PRIVATE_KEY || '';
if (privateKey) privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();
const jsonKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '';

if (!projectId && !jsonKey) fail('no staging credentials (FIREBASE_PROJECT_ID* or FIREBASE_SERVICE_ACCOUNT_KEY).');

// Resolve the project id BEFORE touching any credential constructor so the
// production guard cannot be bypassed by a malformed key throwing first.
let resolvedProject = projectId;
if (!resolvedProject && jsonKey) {
  try {
    resolvedProject = JSON.parse(jsonKey).project_id || '';
  } catch {
    fail('FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON.');
  }
}

if (resolvedProject === PROD_PROJECT_ID) {
  fail(`resolved project is the PRODUCTION project (${PROD_PROJECT_ID}). Staging must use its own project.`);
}

let credential;
if (projectId && clientEmail && privateKey) {
  credential = cert({ projectId, clientEmail, privateKey });
} else {
  credential = cert(JSON.parse(jsonKey));
}

// Same resolution rule as src/lib/firebase/database-id.ts: code constant,
// env override only.
const dbId = (process.env.FIREBASE_DATABASE_ID || '').trim() || CANONICAL_DB_ID;
if (dbId !== CANONICAL_DB_ID) {
  fail(`effective database id is "${dbId}", expected "${CANONICAL_DB_ID}".`);
}

const app = getApps().length ? getApps()[0] : initializeApp({ credential });
// SAME accessor shape as the app: getFirestore(app, <explicit db id>).
const db = getFirestore(app, dbId);

console.log(`[probe] project=${resolvedProject} database=${dbId} (read-only)`);

// Same collections the app touches on the notify + initiate paths.
const PATHS = [
  ['payment_requests', 'probe-doc-that-cannot-exist-000'],
  ['transactions', 'probe-doc-that-cannot-exist-000'],
  ['users', 'probe-doc-that-cannot-exist-000'],
  ['wallets', 'probe-doc-that-cannot-exist-000'],
  ['payments', 'probe-doc-that-cannot-exist-000'],
];

let notFound = 0;
for (const [col, id] of PATHS) {
  const path = `${col}/${id}`;
  try {
    const snap = await db.collection(col).doc(id).get();
    // A get() on a missing doc returns exists=false, NOT a throw. A throw
    // with code 5 here means the collection/database path itself is wrong.
    console.log(`[probe] ${path}: ${snap.exists ? 'EXISTS (unexpected)' : 'OK (missing doc reads clean)'}`);
  } catch (err) {
    const code = err?.code;
    if (code === 5) {
      notFound += 1;
      console.log(`[probe] ${path}: NOT_FOUND (code 5) — bad path/project/database. message=${err?.message}`);
    } else {
      console.log(`[probe] ${path}: ERROR code=${code} message=${err?.message}`);
    }
  }
}

console.log(`[probe] done. NOT_FOUND paths: ${notFound}/${PATHS.length}`);
process.exit(0);
