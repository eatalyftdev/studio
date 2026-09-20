/**
 * @fileOverview EataLyft — Firebase Admin Data Helpers
 * Server-side Firestore read/write utilities consumed by /api/data/* routes.
 * Removes Firebase CLIENT SDK from the browser; all Firestore access goes
 * through API routes backed by the Admin SDK.
 *
 * Node.js runtime only — never import in edge handlers.
 */

import type { Firestore, WhereFilterOp } from 'firebase-admin/firestore';

// ── Serialization ─────────────────────────────────────────────────────────────

/** Recursively convert Firestore Timestamp / GeoPoint fields to plain values. */
export function serializeDoc(data: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === null || v === undefined) {
      out[k] = v;
    } else if (typeof v === 'object' && typeof (v as any).toDate === 'function') {
      out[k] = (v as any).toDate().toISOString();
    } else if (typeof v === 'object' && 'seconds' in v && 'nanoseconds' in v) {
      out[k] = new Date((v as any).seconds * 1000).toISOString();
    } else if (typeof v === 'object' && '_latitude' in v && '_longitude' in v) {
      out[k] = { lat: (v as any)._latitude, lng: (v as any)._longitude };
    } else if (Array.isArray(v)) {
      out[k] = v.map(item =>
        item && typeof item === 'object' ? serializeDoc(item) : item
      );
    } else if (typeof v === 'object') {
      out[k] = serializeDoc(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

// ── Reads ─────────────────────────────────────────────────────────────────────

/** Fetch a single Firestore document by ID. Returns null if not found. */
export async function getFireDoc<T = any>(
  db: Firestore,
  col: string,
  id: string,
): Promise<(T & { id: string }) | null> {
  const snap = await db.collection(col).doc(id).get();
  if (!snap.exists) return null;
  return { id: snap.id, ...serializeDoc(snap.data()!) } as T & { id: string };
}

export interface FireFilter {
  field: string;
  op: WhereFilterOp;
  value: any;
}

export interface FireQueryOpts {
  orderByField?: string;
  orderDir?: 'asc' | 'desc';
  limitCount?: number;
}

/** Query a Firestore collection with optional filters/ordering/limit. */
export async function queryFireCollection<T = any>(
  db: Firestore,
  col: string,
  filters: FireFilter[] = [],
  opts: FireQueryOpts = {},
): Promise<(T & { id: string })[]> {
  let q: FirebaseFirestore.Query = db.collection(col);
  for (const f of filters) {
    q = q.where(f.field, f.op, f.value);
  }
  if (opts.orderByField) {
    q = q.orderBy(opts.orderByField, opts.orderDir ?? 'desc');
  }
  if (opts.limitCount) {
    q = q.limit(opts.limitCount);
  }
  const snap = await q.get();
  return snap.docs.map(
    d => ({ id: d.id, ...serializeDoc(d.data()) } as T & { id: string }),
  );
}

// ── Writes ────────────────────────────────────────────────────────────────────

/** Shallow-merge fields into a Firestore document (adds updatedAt). */
export async function updateFireDoc(
  db: Firestore,
  col: string,
  id: string,
  data: Record<string, any>,
): Promise<void> {
  const { FieldValue } = await import('firebase-admin/firestore');
  await db.collection(col).doc(id).update({
    ...data,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

// ── Role → Collection map ─────────────────────────────────────────────────────

export const ROLE_COLLECTION: Record<string, string> = {
  driver:        'drivers',
  vendor:        'vendors',
  agent:         'delivery_agents',
  delivery_agent:'delivery_agents',
  handyman:      'handymen',
  nanny:         'nannies',
  hotel:         'hotels',
  user:          'users',
  rider:         'users',
  admin:         'admins',
  superAdmin:    'admins',
  super_admin:   'admins',
};

// ── Role → Collection resolution with legacy alias fallback ─────────────────

/**
 * Resolve the Firestore collection for a profile document.
 * Uses the canonical collection from ROLE_COLLECTION, then falls back to the
 * legacy alias (e.g. `agents` for delivery_agents) if the canonical doc is
 * missing — mirrors `src/app/agent/layout.tsx` behaviour.
 */
export async function resolveProfileCollection(
  db: Firestore,
  role: string,
  uid: string,
): Promise<string> {
  const canonical = ROLE_COLLECTION[role] ?? 'users';
  const aliases: Record<string, string> = {
    delivery_agents: 'agents',
  };
  try {
    const snap = await db.collection(canonical).doc(uid).get();
    if (snap.exists) return canonical;
  } catch {
    return canonical;
  }
  const legacy = aliases[canonical];
  if (legacy) {
    try {
      const legacySnap = await db.collection(legacy).doc(uid).get();
      if (legacySnap.exists) return legacy;
    } catch { /* fall through to canonical */ }
  }
  return canonical;
}
