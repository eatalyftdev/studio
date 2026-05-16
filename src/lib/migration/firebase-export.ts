/**
 * Firebase read/export helpers for Firebase → Supabase migration.
 */
import type { Auth, UserRecord } from 'firebase-admin/auth';
import type { DocumentData, Firestore } from 'firebase-admin/firestore';
import {
  DocumentReference,
  GeoPoint,
  Timestamp,
  FieldPath,
} from 'firebase-admin/firestore';
import { withRetries } from '@/lib/migration/retry';

export interface SerializedAuthUser {
  uid: string;
  email?: string;
  displayName?: string;
  phoneNumber?: string;
  photoURL?: string;
  disabled: boolean;
  customClaims: Record<string, unknown>;
  createdAt?: string | null;
  lastSignInTime?: string | null;
}

export interface ExportedDoc {
  id: string;
  data: Record<string, unknown>;
}

export interface WalletBundle {
  walletId: string;
  data: Record<string, unknown>;
  transactions: ExportedDoc[];
}

export interface FirebaseExportPayload {
  authUsers: SerializedAuthUser[];
  collectionDocs: Record<string, ExportedDoc[]>;
  wallets: WalletBundle[];
  detectedRoots: string[];
  collectionCounts: Record<string, number>;
  firestoreApproxTotal: number;
  storageFileCountEstimate: number;
  settingsFieldHints: Record<string, number>;
}

export function serializeFirestoreValue(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  if (v instanceof Timestamp) return { __type: 'timestamp', iso: v.toDate().toISOString() };
  if (v instanceof GeoPoint) return { __type: 'geopoint', lat: v.latitude, lng: v.longitude };
  if (v instanceof DocumentReference) return { __type: 'docref', path: v.path };
  if (v instanceof Uint8Array) return { __type: 'bytes', b64: Buffer.from(v).toString('base64') };

  const maybeTs = v as Partial<Timestamp> & Record<string, unknown>;
  if (typeof maybeTs.seconds === 'number' && typeof maybeTs.nanoseconds === 'number')
    try {
      return serializeFirestoreValue(new Timestamp(maybeTs.seconds, maybeTs.nanoseconds));
    } catch {}

  const refLike = v as { path?: unknown; id?: unknown };
  if (typeof refLike?.path === 'string' && typeof refLike.id === 'string') {
    return { __type: 'docref', path: refLike.path };
  }

  return v;
}

function serializeDocumentData(data: DocumentData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!data) return out;
  for (const [k, raw] of Object.entries(data))
    try {
      out[k] = walkSerialize(raw);
    } catch {
      out[k] = { __error: true, hint: typeof raw };
    }
  return out;
}

function walkSerialize(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  const ser = serializeFirestoreValue(v);
  if (Array.isArray(ser)) return ser.map(walkSerialize);
  if (ser && typeof ser === 'object' && !('__type' in (ser as object)))
    try {
      const o = ser as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k2, vv] of Object.entries(o)) out[k2] = walkSerialize(vv);
      return out;
    } catch {}
  return ser;
}

function docSnapToExported(id: string, data?: DocumentData): ExportedDoc | null {
  if (!data) return null;
  return { id, data: serializeDocumentData(data) };
}

async function aggregateCount(db: Firestore, coll: string): Promise<number> {
  try {
    const snap = await withRetries(`count:${coll}`, async () =>
      db.collection(coll).count().get()
    );
    const agg = snap.data() as unknown as {
      count?: number;
      aggregateQuery?: unknown;
      aggregation?: unknown;
    };
    if (typeof agg.count === 'number') return agg.count;
  } catch {
    /** fall through full fetch */
  }
  const all = await withRetries(`count_fallback:${coll}`, async () =>
    db.collection(coll).select(FieldPath.documentId()).get()
  );
  return all.size;
}

export async function listAllAuthUsers(auth: Auth): Promise<SerializedAuthUser[]> {
  const users: SerializedAuthUser[] = [];
  let token: string | undefined;
  do {
    const res = await withRetries('auth.listUsers', async () =>
      auth.listUsers(1000, token)
    );
    for (const u of res.users) users.push(serializeFirebaseUser(u));
    token = res.pageToken as string | undefined;
  } while (token);
  return users;
}

function serializeFirebaseUser(u: UserRecord): SerializedAuthUser {
  const md = u.metadata as {
    creationTime?: string;
    lastSignInTime?: string | null;
  };
  const claimsRaw = u.customClaims;
  const claims: Record<string, unknown> =
    claimsRaw && typeof claimsRaw === 'object' ? (claimsRaw as Record<string, unknown>) : {};
  return {
    uid: u.uid,
    email: u.email || undefined,
    displayName: u.displayName || undefined,
    phoneNumber: u.phoneNumber || undefined,
    photoURL: u.photoURL || undefined,
    disabled: !!u.disabled,
    customClaims: claims,
    createdAt: md.creationTime ?? null,
    lastSignInTime: md.lastSignInTime ?? null,
  };
}

async function fetchCollectionDocs(db: Firestore, coll: string): Promise<ExportedDoc[]> {
  const snaps = await withRetries(`snap:${coll}`, async () => db.collection(coll).get());
  const docs: ExportedDoc[] = [];
  for (const d of snaps.docs) {
    const ex = docSnapToExported(d.id, d.data());
    if (ex) docs.push(ex);
  }
  return docs;
}

async function fetchWalletBundles(db: Firestore): Promise<WalletBundle[]> {
  const snaps = await withRetries('wallets:root', async () => db.collection('wallets').get());
  const out: WalletBundle[] = [];

  for (const d of snaps.docs) {
    const txSnaps = await withRetries(`wallet:tx:${d.id}`, async () =>
      d.ref.collection('transactions').get()
    );
    const transactions: ExportedDoc[] = [];
    for (const t of txSnaps.docs) {
      const x = docSnapToExported(t.id, t.data());
      if (x) transactions.push(x);
    }

    const dataSnap = docSnapToExported(d.id, d.data());
    out.push({
      walletId: d.id,
      data: dataSnap?.data ?? {},
      transactions,
    });
  }
  return out;
}

async function estimateStorageFiles(): Promise<number> {
  try {
    const { getStorage } = await import('firebase-admin/storage');
    const { getApps } = await import('firebase-admin/app');
    if (getApps().length === 0) return 0;

    let total = 0;
    const storage = getStorage();
    const [buckets] = await storage.getBuckets();
    for (const bucket of buckets) {
      await new Promise<void>((resolve, reject) => {
        const stream = bucket.getFilesStream({ prefix: '', autoPaginate: true });
        stream.on('data', () => {
          total++;
        });
        stream.on('error', (e) => reject(e));
        stream.on('end', () => resolve());
      }).catch(() => {});
    }

    return total;
  } catch {
    return -1;
  }
}

/** Full export snapshot (heavy — run once per migration / dry-run preview). */
export async function exportAllFromFirebase(auth: Auth, db: Firestore): Promise<FirebaseExportPayload> {
  const KNOWN_ROOT_COLLECTIONS = [
    'users',
    'drivers',
    'agents',
    'handymen',
    'nannies',
    'maids',
    'hotels',
    'settings',
    'config',
    'remoteConfig',
    'appConfig',
    'admin',
    'admins',
    'bookings',
  ] as const;

  const [authUsers, rootCols] = await Promise.all([
    listAllAuthUsers(auth),
    withRetries('listCollections', async () => db.listCollections()),
  ]);

  const detectedRoots = rootCols.map((r) => r.id);
  const collectionDocs: Record<string, ExportedDoc[]> = {};
  const collectionCounts: Record<string, number> = {};

  /** Collections to pull as flat lists (excluding wallet structure). */
  const pullRoots = [...new Set([...detectedRoots, ...KNOWN_ROOT_COLLECTIONS])].filter((c) => c !== 'wallets');

  for (const root of pullRoots)
    collectionCounts[root] = await aggregateCount(db, root).catch(async () =>
      fetchCollectionDocs(db, root).then((docs) => docs.length)
    );

  let firestoreApproxTotal = Object.values(collectionCounts).reduce((a, n) => a + n, 0);

  for (const root of pullRoots) collectionDocs[root] = await fetchCollectionDocs(db, root).catch(() => []);

  const wallets = await fetchWalletBundles(db);
  firestoreApproxTotal += wallets.reduce((s, w) => s + (w.transactions?.length ?? 0), 0);

  const storageFileCountEstimate = await estimateStorageFiles();

  const estimatedSettingsFields =
    (collectionDocs.settings?.reduce((acc, d) => acc + Object.keys(d.data).length, 0) ?? 0) +
    (collectionDocs.config?.reduce((acc, d) => acc + Object.keys(d.data).length, 0) ?? 0) +
    (collectionDocs.remoteConfig?.reduce((acc, d) => acc + Object.keys(d.data).length, 0) ?? 0) +
    (collectionDocs.appConfig?.reduce((acc, d) => acc + Object.keys(d.data).length, 0) ?? 0);

  return {
    authUsers,
    collectionDocs,
    wallets,
    detectedRoots,
    collectionCounts,
    firestoreApproxTotal,
    storageFileCountEstimate,
    settingsFieldHints: { estimatedFlattenedPairs: estimatedSettingsFields },
  };
}

export interface MigrationQuickStats {
  firebaseUsers: number;
  firestoreDocsApprox: number;
  storageFiles: number;
  settingsDocsApprox: number;
}

/** Lightweight stats for `/api/migrate/stats` (counts only — no bulk doc reads). */
export async function getMigrationQuickStats(auth: Auth, db: Firestore): Promise<MigrationQuickStats> {
  const firebaseUsers = (await listAllAuthUsers(auth)).length;

  const hinted = [
    'users',
    'drivers',
    'agents',
    'handymen',
    'nannies',
    'maids',
    'hotels',
    'settings',
    'config',
    'remoteConfig',
    'appConfig',
    'admin',
    'admins',
    'bookings',
  ];
  const listed = await withRetries('qc:listRoots', async () => db.listCollections());
  const names = new Set<string>([...hinted, ...listed.map((c) => c.id)]);

  let firestoreDocsApprox = 0;
  let settingsDocsApprox = 0;
  const settingsSet = new Set(['settings', 'config', 'remoteConfig', 'appConfig']);

  for (const n of names) {
    if (n === 'wallets') continue;
    const c = await aggregateCount(db, n);
    firestoreDocsApprox += c;
    if (settingsSet.has(n)) settingsDocsApprox += c;
  }

  /** wallet subtransactions are not included — full export adds them separately. */

  return {
    firebaseUsers,
    firestoreDocsApprox,
    settingsDocsApprox,
    storageFiles: await estimateStorageFiles(),
  };
}
