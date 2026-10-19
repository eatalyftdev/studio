/**
 * Manifest persistence — Firestore (server-only). Replaces the `bus_manifests`
 * Postgres tables, which were never provisioned in the live project.
 *
 * Layout:
 *   bus_manifests/{id}                     metadata (snake_case, same shape)
 *   bus_manifests/{id}/bus_manifest_items  one doc per ticket
 *   bus_manifests/{id}/pdf_chunks          PDF bytes, <1 MiB per doc
 *   bus_manifest_hashes/{sha}              idempotency lock per (trip, data hash)
 *   bus_manifest_counters/{tripId}         monotonic version allocator
 *   bus_manifest_downloads/{auto}          audit trail
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { getAdminFirestore } from '../firebase-admin';
import type { Firestore } from 'firebase-admin/firestore';

const MANIFESTS = 'bus_manifests';
const ITEMS = 'bus_manifest_items';
const CHUNKS = 'pdf_chunks';
const HASHES = 'bus_manifest_hashes';
const COUNTERS = 'bus_manifest_counters';
const DOWNLOADS = 'bus_manifest_downloads';

/** Firestore rejects documents over 1 MiB; leave headroom for field names. */
const PDF_CHUNK_BYTES = 700 * 1024;
const PDF_URL_TTL_SECONDS = 120;

export interface ManifestRow {
  id: string;
  agency_id: string;
  trip_id: string;
  version: number;
  status: string;
  generated_by: string;
  generated_at: string;
  data_hash: string;
  trip_snapshot: Record<string, unknown>;
  totals: Record<string, unknown>;
  pdf_path: string | null;
  pdf_sha256: string | null;
}

function store(): Firestore {
  const db = getAdminFirestore();
  if (!db) throw new Error('MANIFEST_DB_OFFLINE: Firestore admin is not configured');
  return db;
}

function rowOf(id: string, data: Record<string, unknown>): ManifestRow {
  return { ...(data as unknown as ManifestRow), id };
}

export async function getManifestById(manifestId: string): Promise<ManifestRow | null> {
  const doc = await store().collection(MANIFESTS).doc(manifestId).get();
  return doc.exists ? rowOf(doc.id, doc.data() ?? {}) : null;
}

export async function latestManifest(tripId: string): Promise<ManifestRow | null> {
  // No composite index: one equality filter, sorted client-side (few versions).
  const snap = await store().collection(MANIFESTS).where('trip_id', '==', tripId).limit(100).get();
  const rows = snap.docs.map((d) => rowOf(d.id, d.data()));
  rows.sort((a, b) => Number(b.version) - Number(a.version));
  return rows[0] ?? null;
}

export async function listTripManifests(
  tripId: string,
): Promise<Array<Pick<ManifestRow, 'id' | 'version' | 'status' | 'generated_by' | 'generated_at' | 'totals'>>> {
  const snap = await store().collection(MANIFESTS).where('trip_id', '==', tripId).limit(100).get();
  return snap.docs
    .map((d) => rowOf(d.id, d.data()))
    .sort((a, b) => Number(b.version) - Number(a.version))
    .map((m) => ({
      id: m.id,
      version: m.version,
      status: m.status,
      generated_by: m.generated_by,
      generated_at: m.generated_at,
      totals: m.totals,
    }));
}

export async function listAgencyManifests(
  agencyId: string,
): Promise<Array<Pick<ManifestRow, 'id' | 'trip_id' | 'version' | 'status' | 'generated_by' | 'generated_at' | 'totals'>>> {
  const snap = await store().collection(MANIFESTS).where('agency_id', '==', agencyId).limit(100).get();
  return snap.docs
    .map((d) => rowOf(d.id, d.data()))
    .sort((a, b) => String(b.generated_at).localeCompare(String(a.generated_at)))
    .slice(0, 50)
    .map((m) => ({
      id: m.id,
      trip_id: m.trip_id,
      version: m.version,
      status: m.status,
      generated_by: m.generated_by,
      generated_at: m.generated_at,
      totals: m.totals,
    }));
}

export async function manifestItems(manifestId: string): Promise<Array<Record<string, unknown>>> {
  const snap = await store()
    .collection(MANIFESTS)
    .doc(manifestId)
    .collection(ITEMS)
    .orderBy('seat_label')
    .get();
  return snap.docs.map((d) => d.data());
}

export async function saveManifest(input: {
  agencyId: string;
  tripId: string;
  status: 'draft' | 'final';
  generatedBy: string;
  dataHash: string;
  tripSnapshot: Record<string, unknown>;
  totals: Record<string, unknown>;
  items: Array<{
    ticketId: string;
    seat: string;
    name: string;
    phone: string;
    reference: string;
    method: string;
    amountXaf: number;
    soldByUserId: string | null;
    soldByName: string;
    source: string;
  }>;
}): Promise<{ manifest: ManifestRow; reused: boolean }> {
  const db = store();
  const hashId = createHash('sha256').update(`${input.tripId}\u0000${input.dataHash}`).digest('hex');
  const hashRef = db.collection(HASHES).doc(hashId);
  const counterRef = db.collection(COUNTERS).doc(input.tripId);
  const manifestRef = db.collection(MANIFESTS).doc();
  const now = new Date().toISOString();

  const outcome = await db.runTransaction(async (tx) => {
    const hashSnap = await tx.get(hashRef);
    if (hashSnap.exists) {
      return { reused: true as const, manifestId: String(hashSnap.get('manifest_id') || '') };
    }
    const counterSnap = await tx.get(counterRef);
    const version = Number(counterSnap.get('version') || 0) + 1;
    tx.set(counterRef, { trip_id: input.tripId, version, updated_at: now }, { merge: true });
    tx.set(manifestRef, {
      id: manifestRef.id,
      agency_id: input.agencyId,
      trip_id: input.tripId,
      version,
      status: input.status,
      generated_by: input.generatedBy,
      generated_at: now,
      data_hash: input.dataHash,
      trip_snapshot: input.tripSnapshot,
      totals: input.totals,
      pdf_path: null,
      pdf_sha256: null,
    });
    const seen = new Set<string>();
    for (const it of input.items) {
      const itemId = createHash('sha256').update(it.ticketId).digest('hex').slice(0, 32);
      if (seen.has(itemId)) continue;
      seen.add(itemId);
      tx.set(manifestRef.collection(ITEMS).doc(itemId), {
        manifest_id: manifestRef.id,
        ticket_id: it.ticketId,
        seat_label: it.seat,
        traveller_name: it.name,
        phone: it.phone,
        reference: it.reference,
        payment_method: it.method,
        amount_xaf: it.amountXaf,
        sold_by_user_id: it.soldByUserId,
        sold_by_name: it.soldByName,
        source: it.source,
      });
    }
    tx.set(hashRef, {
      manifest_id: manifestRef.id,
      trip_id: input.tripId,
      data_hash: input.dataHash,
      created_at: now,
    });
    return { reused: false as const, manifestId: manifestRef.id };
  });

  const manifest = await getManifestById(outcome.manifestId);
  if (!manifest) throw new Error('MANIFEST_STORE_FAILED: manifest vanished after write');
  return { manifest, reused: outcome.reused };
}

export async function setManifestPdf(
  manifestId: string,
  pdfBytes: Uint8Array,
  pdfSha256: string,
): Promise<void> {
  const db = store();
  const ref = db.collection(MANIFESTS).doc(manifestId);
  const bytes = pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes as ArrayLike<number>);
  const total = Math.max(1, Math.ceil(bytes.length / PDF_CHUNK_BYTES));

  const existing = await ref.collection(CHUNKS).get();
  const batch = db.batch();
  for (const doc of existing.docs) batch.delete(doc.ref);
  for (let i = 0; i < total; i++) {
    const slice = bytes.subarray(i * PDF_CHUNK_BYTES, Math.min((i + 1) * PDF_CHUNK_BYTES, bytes.length));
    batch.set(ref.collection(CHUNKS).doc(String(i).padStart(4, '0')), {
      idx: i,
      count: total,
      data: Buffer.from(slice),
    });
  }
  batch.set(
    ref,
    {
      pdf_path: `firestore:${manifestId}`,
      pdf_sha256: pdfSha256,
      pdf_bytes: bytes.length,
      updated_at: new Date().toISOString(),
    },
    { merge: true },
  );
  await batch.commit();
}

export async function loadManifestPdf(manifestId: string): Promise<Uint8Array | null> {
  const snap = await store()
    .collection(MANIFESTS)
    .doc(manifestId)
    .collection(CHUNKS)
    .orderBy('idx')
    .get();
  if (snap.empty) return null;
  const parts = snap.docs.map((d) => Buffer.from(d.get('data') as Uint8Array));
  return new Uint8Array(Buffer.concat(parts));
}

export async function auditDownload(manifestId: string, userId: string, ipHash: string): Promise<void> {
  await store().collection(DOWNLOADS).add({
    manifest_id: manifestId,
    user_id: userId,
    ip_hash: ipHash,
    created_at: new Date().toISOString(),
  });
}

function pdfSecret(): string | null {
  return (
    process.env.MANIFEST_PDF_SECRET ||
    process.env.TICKET_QR_SECRET ||
    process.env.CRON_SECRET ||
    null
  );
}

/** Short-lived capability token for the PDF byte stream (no auth header needed). */
export function signManifestPdfToken(manifestId: string, nowMs = Date.now()): string | null {
  const secret = pdfSecret();
  if (!secret) return null;
  const exp = Math.floor(nowMs / 1000) + PDF_URL_TTL_SECONDS;
  const sig = createHmac('sha256', secret).update(`${manifestId}.${exp}`).digest('base64url');
  return `${exp}.${sig}`;
}

export function verifyManifestPdfToken(
  manifestId: string,
  token: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  const secret = pdfSecret();
  if (!secret || !token) return false;
  const [expRaw, sig] = token.split('.');
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp * 1000 < nowMs) return false;
  const expected = createHmac('sha256', secret).update(`${manifestId}.${exp}`).digest('base64url');
  const a = Buffer.from(sig || '', 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function manifestPdfUrl(manifestId: string, token: string): string {
  return `/api/bus/manifests/${encodeURIComponent(manifestId)}/file?t=${encodeURIComponent(token)}`;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}
