/**
 * Vendor role consolidation migration (Task 1).
 *
 * Copies `shops` + `stores` profile docs into the canonical `vendors`
 * collection with a mapped `business_type`, and normalizes legacy
 * `business_type` values already on `vendors` docs. Creator/influencer need
 * no data move (same `creators` collection; `influencer` role claims resolve
 * through `canonicalRole()` in src/lib/auth/role-canonical.ts).
 *
 * Idempotent: every write is guarded — a doc already carrying
 * `migratedFrom`+`migratedAt` (copies) or an already-canonical
 * `business_type` (normalizations) is skipped. Safe to re-run.
 * Never deletes source docs; route removal is handled by next.config 308s.
 *
 * Usage:
 *   npx tsx scripts/migrate-vendor-roles.ts --dry-run   # print plan, write nothing
 *   npx tsx scripts/migrate-vendor-roles.ts             # apply
 *
 * Requires the Firebase Admin service-account env (same as
 * scripts/firebase-export.ts): FB_PROJECT_ID, FB_CLIENT_EMAIL,
 * FB_PRIVATE_KEY. Writes to the named `eatalyft` database, never `(default)`.
 */

import * as admin from 'firebase-admin';
import { firestoreDatabaseId } from '../src/lib/firebase/database-id';
import { canonicalBusinessType } from '../src/lib/auth/role-config';

const DRY_RUN = process.argv.includes('--dry-run');

function serviceAccount() {
  const privateKey = (process.env.FB_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  return {
    projectId: process.env.FB_PROJECT_ID!,
    clientEmail: process.env.FB_CLIENT_EMAIL!,
    privateKey,
  };
}

async function main() {
  if (!process.env.FB_PROJECT_ID || !process.env.FB_CLIENT_EMAIL || !process.env.FB_PRIVATE_KEY) {
    throw new Error('Missing FB_PROJECT_ID / FB_CLIENT_EMAIL / FB_PRIVATE_KEY');
  }
  const app = admin.initializeApp({ credential: admin.credential.cert(serviceAccount()) });
  const db = app.firestore(firestoreDatabaseId());

  let copied = 0;
  let normalized = 0;
  let skipped = 0;

  // 1. shops + stores → vendors (copy, never delete source)
  for (const [srcCollection, fallbackType] of [['shops', 'ecommerce'], ['stores', 'ecommerce']] as const) {
    const snap = await db.collection(srcCollection).get();
    for (const doc of snap.docs) {
      const target = db.collection('vendors').doc(doc.id);
      const existing = await target.get();
      if (existing.exists && (existing.data()?.migratedFrom || existing.data()?.business_type)) {
        skipped++;
        continue;
      }
      const data = doc.data();
      const payload = {
        ...data,
        business_type: canonicalBusinessType(data.business_type ?? data.businessType ?? fallbackType),
        role: 'vendor',
        migratedFrom: srcCollection,
        migratedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (DRY_RUN) {
        console.log(`[dry-run] copy ${srcCollection}/${doc.id} -> vendors/${doc.id} (business_type=${payload.business_type})`);
      } else {
        await target.set(payload, { merge: true });
      }
      copied++;
    }
  }

  // 2. Normalize legacy business_type values already on vendors docs
  const vendors = await db.collection('vendors').get();
  for (const doc of vendors.docs) {
    const data = doc.data();
    const current = data.business_type ?? data.businessType;
    if (!current) continue;
    const canonical = canonicalBusinessType(current);
    if (canonical === current) {
      skipped++;
      continue;
    }
    if (DRY_RUN) {
      console.log(`[dry-run] normalize vendors/${doc.id} business_type ${current} -> ${canonical}`);
    } else {
      await doc.ref.set({ business_type: canonical }, { merge: true });
    }
    normalized++;
  }

  console.log(
    `${DRY_RUN ? '[dry-run] ' : ''}done: copied=${copied} normalized=${normalized} skipped=${skipped}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
