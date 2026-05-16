/**
 * Supabase-side writes used by Firebase → Supabase migration.
 */
import crypto from 'crypto';
import type { ExportedDoc, SerializedAuthUser, FirebaseExportPayload } from '@/lib/migration/firebase-export';
import type { MigrationRowError } from '@/lib/migration/types';
import type { Pool } from 'pg';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UidMap } from '@/lib/migration/uid-map';
import { withRetries } from '@/lib/migration/retry';

const VALID_PG_ROLES = new Set([
  'customer',
  'driver',
  'agent',
  'handyman',
  'nanny',
  'cleaner',
  'hotel',
  'vendor',
  'agency',
  'creator',
  'dispatch',
  'accountant',
  'admin',
  'superadmin',
]);

const ROLE_REDIRECTS: Record<string, string> = {
  maid: 'cleaner',
  super_admin: 'superadmin',
  super_administrator: 'superadmin',
};

export function mapToPgRole(claimOrDocRole: string | undefined): string {
  const raw = (claimOrDocRole || 'customer').trim();
  let r = ROLE_REDIRECTS[raw.toLowerCase()] ?? raw.toLowerCase();
  if (/^superadmin$/i.test(r)) r = 'superadmin';
  if (!VALID_PG_ROLES.has(r)) return 'customer';
  return r;
}

export async function pgTableNameForExtras(collection: string): Promise<string> {
  let safe = sanitizeCollection(
    collection.replace(/[^a-zA-Z0-9_\-]/gi, '_').toLowerCase() || 'unknown'
  );
  let name = (`migrated_${safe}`).replace(/__/g, '_');
  if (name.length > 63) name = name.slice(0, 63).replace(/_+$/, '');
  return name;
}

function sanitizeCollection(s: string) {
  if (/^[0-9]/.test(s)) return `c_${s}`;
  return s;
}

export async function ensureGenericMigratedTable(
  pool: Pool | null,
  tableName: string,
  dryRun: boolean
) {
  if (dryRun || !pool) return;
  const hit = await pool.query(
    `SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = $1 LIMIT 1`,
    [tableName]
  );
  if ((hit.rows?.length ?? 0) > 0) return;
  if (!/^migrated_[a-z0-9_]+$/.test(tableName)) throw new Error(`Unsafe table identifier: ${tableName}`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public."${tableName}" (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL DEFAULT '{}',
      migrated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

export async function upsertGenericMigrated(
  pool: Pool | null,
  table: string,
  docs: ExportedDoc[],
  dryRun: boolean
): Promise<number> {
  if (dryRun || !pool || docs.length === 0) return 0;
  if (!/^migrated_[a-z0-9_]+$/.test(table)) throw new Error(`Unsafe table identifier: ${table}`);

  const client = await pool.connect();
  let n = 0;
  try {
    await client.query('BEGIN');
    for (const d of docs) {
      await client.query(
        `INSERT INTO public."${table}"(id, data) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, migrated_at = NOW()`,
        [d.id, JSON.stringify(d.data)]
      );
      n++;
    }
    await client.query('COMMIT');
  } catch {
    await client.query('ROLLBACK').catch(() => {});
    throw new Error(`Generic upsert failed for ${table}`);
  } finally {
    client.release();
  }
  return n;
}

async function lookupAuthUidByFirebaseOrEmail(
  pool: Pool,
  firebaseUid: string,
  email?: string
): Promise<string | null> {
  const fb = await pool.query(
    `SELECT id FROM auth.users WHERE raw_user_meta_data->>'firebase_uid' = $1 LIMIT 1`,
    [firebaseUid]
  );
  if (fb.rows[0]?.id) return fb.rows[0].id as string;
  if (email) {
    const em = await pool.query(`SELECT id FROM auth.users WHERE email ILIKE $1 LIMIT 1`, [email.trim()]);
    if (em.rows[0]?.id) return em.rows[0].id as string;
  }
  return null;
}

function pickFirestoreUserDoc(fx: FirebaseExportPayload, firebaseUid: string): ExportedDoc | undefined {
  return fx.collectionDocs.users?.find((d) => d.id === firebaseUid);
}

export async function reconcileProfileRow(
  pool: Pool | null,
  row: Record<string, unknown>,
  dryRun: boolean,
  firebaseUid: string | null | undefined,
  pgRoleFallback: string
) {
  if (dryRun || !pool || !firebaseUid || !row.id) return;

  await pool.query(
    `UPDATE public.profiles SET
       email               = COALESCE($2::text, email),
       display_name        = COALESCE(NULLIF(trim($3::text), ''), display_name),
       first_name          = COALESCE(NULLIF(trim($4::text), ''), first_name),
       last_name           = COALESCE(NULLIF(trim($5::text), ''), last_name),
       phone               = COALESCE(NULLIF(trim($6::text), ''), phone),
       photo_url           = COALESCE(NULLIF(trim($7::text), ''), photo_url),
       firebase_uid        = COALESCE(NULLIF(trim($8::text), ''), firebase_uid),
       role                = CASE WHEN NULLIF(trim($9::text), '') IS NOT NULL THEN NULLIF(trim($9::text), '')::public.user_role ELSE role END,
       status              = CASE WHEN NULLIF(trim($10::text), '') IS NOT NULL THEN NULLIF(trim($10::text), '')::public.account_status ELSE status END,
       updated_at          = NOW()
     WHERE id = $1`,
    [
      row.id as string,
      row.email ?? null,
      row.display_name ?? null,
      row.first_name ?? null,
      row.last_name ?? null,
      row.phone ?? null,
      row.photo_url ?? null,
      firebaseUid,
      (() => {
        const r =
          coerceRoleText((row.role as string | undefined) ?? '') || pgRoleFallback || 'customer';
        return trimOrEmpty(r);
      })(),
      coerceStatus(row.status),
    ]
  );
}

async function insertExtension(pool: Pool, role: string, profileId: string, doc?: ExportedDoc) {
  if (!doc?.data || !pool) return;

  async function seed(tbl: string) {
    await pool.query(`INSERT INTO public.${tbl} (id) VALUES ($1) ON CONFLICT DO NOTHING`, [profileId]);
  }

  const d = doc.data;

  switch (role) {
    case 'driver': {
      await seed('driver_profiles');
      await simplePatch(pool, 'driver_profiles', profileId, d, [
        'vehicle_type',
        'vehicle_model',
        'vehicle_plate',
        'license_number',
        'is_available',
        'is_online',
        'rating',
        'total_trips',
        'is_verified',
        'account_status',
      ]);
      break;
    }
    case 'agent': {
      await seed('agent_profiles');
      await simplePatch(pool, 'agent_profiles', profileId, d, [
        'vehicle_type',
        'vehicle_model',
        'vehicle_plate',
        'region',
        'city',
        'is_available',
        'is_online',
        'rating',
        'total_deliveries',
        'is_verified',
        'account_status',
      ]);
      break;
    }
    case 'handyman': {
      await seed('handyman_profiles');
      await simplePatch(pool, 'handyman_profiles', profileId, d, [
        'specialty',
        'skills',
        'rate_per_hour',
        'address',
        'latitude',
        'longitude',
        'is_available',
        'rating',
        'total_jobs',
        'is_verified',
        'account_status',
      ]);
      break;
    }
    case 'nanny': {
      await seed('nanny_profiles');
      await simplePatch(pool, 'nanny_profiles', profileId, d, [
        'service_type',
        'experience_yrs',
        'languages',
        'rate_per_hour',
        'address',
        'latitude',
        'longitude',
        'is_available',
        'rating',
        'total_jobs',
        'is_verified',
        'account_status',
      ]);
      break;
    }
    case 'cleaner': {
      await seed('maid_profiles');
      await simplePatch(pool, 'maid_profiles', profileId, d, [
        'service_type',
        'experience_yrs',
        'languages',
        'rate_per_hour',
        'address',
        'latitude',
        'longitude',
        'is_available',
        'rating',
        'total_jobs',
        'is_verified',
        'account_status',
      ]);
      break;
    }
    case 'hotel': {
      await seed('hotel_profiles');
      await simplePatch(pool, 'hotel_profiles', profileId, d, [
        'property_name',
        'address',
        'city',
        'latitude',
        'longitude',
        'star_rating',
        'is_verified',
        'status',
      ]);
      break;
    }
    default:
      break;
  }
}

async function simplePatch(
  pool: Pool,
  table: string,
  id: string,
  data: Record<string, unknown>,
  keys: string[]
) {
  if (!/^[a-z_]+$/.test(table)) return;
  const sets: string[] = [];
  const vals: unknown[] = [id];
  let ix = 2;
  for (const k of keys) {
    const val = coerceField(data[k] ?? camelOf(k, data));
    if (val === undefined) continue;
    sets.push(`"${k}"=$${ix}`);
    vals.push(val);
    ix++;
  }
  if (sets.length === 0) return;
  await pool.query(`UPDATE public.${table} SET ${sets.join(', ')} WHERE id=$1`, vals).catch(() => {});
}

function camelOf(snakeKey: string, data: Record<string, unknown>): unknown {
  const camel = snakeKey.replace(/_(.)/g, (_, x: string) => x.toUpperCase());
  return data[camel];
}

function coerceNumber(n: unknown): number | undefined {
  if (n === null || n === undefined) return undefined;
  if (typeof n === 'number' && Number.isFinite(n)) return n;
  const x = Number(n);
  if (!Number.isFinite(x)) return undefined;
  return x;
}

function coerceField(v: unknown): unknown {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string' && /^(true|false|yes|no|1|0)$/i.test(v.trim())) {
    return /^(true|yes|1)$/i.test(v.trim());
  }

  const n = coerceNumber(v);
  if (n !== undefined) return n;

  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string');
  if (typeof v === 'string') return v;

  return undefined;
}

/** Admin collection docs merging both naming conventions */
export function collectAdminExportedDocs(payload: FirebaseExportPayload): ExportedDoc[] {
  return [...(payload.collectionDocs.admin ?? []), ...(payload.collectionDocs.admins ?? [])];
}

function trimOrEmpty(v: string) {
  return v.trim();
}

function coerceRoleText(v: string) {
  if (!trimOrEmpty(v ?? '')) return '';
  return mapToPgRole(v);
}

/** Map Firestore-ish status strings onto `public.account_status`. */
export function coerceStatus(raw: unknown): string {
  if (raw === null || raw === undefined) return 'pending';
  const s = `${String(raw).trim().toLowerCase()}`.substring(0, 36);
  const allowed = ['active', 'pending', 'suspended', 'incomplete'];
  if (allowed.includes(s)) return s;
  if (/approved|verified|confirmed/.test(s)) return 'active';
  if (/banned|blocked|inactive|suspend/.test(s)) return 'suspended';
  if (/draft|new|invite/.test(s)) return 'incomplete';
  return 'pending';
}

async function reconcileWallet(
  pool: Pool,
  userId: string,
  bundle?: { data: Record<string, unknown>; transactions?: ExportedDoc[] }
) {
  const bal = coerceNumber(bundle?.data.balance) ?? 0;
  const pts =
    coerceNumber(bundle?.data.points ?? bundle?.data.stars ?? bundle?.data.loyaltyPoints) ?? 0;
  const cur =
    `${bundle?.data.currency ?? 'XAF'}`.replace(/[^\w]/g, '').toUpperCase().slice(0, 12) || 'XAF';

  const w = await pool.query(`SELECT id FROM public.wallets WHERE user_id = $1 LIMIT 1`, [userId]);
  const wid = String(w.rows[0]?.id || '');
  if (!wid || wid === 'undefined') {
    await pool.query(
      `INSERT INTO public.wallets (user_id, balance, points, currency) VALUES ($1, $2, $3, $4)`,
      [userId, bal, pts, cur]
    );
  } else {
    await pool.query(
      `UPDATE public.wallets SET balance=$2::numeric, points=$3::numeric, currency=$4, updated_at=NOW()
       WHERE id=$1`,
      [wid, bal, pts, cur]
    );
  }
}

function mapWalletTxType(t: unknown): 'credit' | 'debit' {
  const s = `${String(t || '').toLowerCase()}`;
  if (/credit|inbound|deposit|cash_in|reward|refund|topup/i.test(s)) return 'credit';
  return 'debit';
}

function coerceIso(v: unknown): string | undefined {
  if (!v) return undefined;
  const obj = typeof v === 'object' ? (v as { __type?: string; iso?: string }) : null;

  let maybeIso = '';
  if (typeof v === 'string') maybeIso = v;
  else if (typeof obj?.iso === 'string') maybeIso = obj.iso;

  if (typeof v === 'object' && v !== null) {
    const sec = coerceNumber((v as { seconds?: unknown }).seconds);
    if (sec !== undefined) return new Date(Math.floor(sec * 1000)).toISOString();
  }

  if (maybeIso) {
    try {
      return new Date(maybeIso).toISOString();
    } catch {
      //
    }
  }

  return undefined;
}

function deterministicUuidFromString(label: string) {
  const hash = crypto.createHash('sha1').update(label).digest();
  const bytes = Uint8Array.from(hash.slice(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  let hex = Buffer.from(bytes).toString('hex');
  hex = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return hex;
}

export async function reconcileWalletTransactionsForUser(
  pool: Pool | null,
  firebaseUidLabel: string,
  userSupabaseId: string,
  txs: ExportedDoc[],
  dryRun: boolean,
  errs: MigrationRowError[]
): Promise<number> {
  if (!pool || dryRun) return txs.length;

  const wSel = await pool.query(`SELECT id FROM public.wallets WHERE user_id=$1 LIMIT 1`, [
    userSupabaseId,
  ]);
  const walletId =
    typeof wSel.rows[0]?.id === 'string' ? (wSel.rows[0].id as string) : undefined;

  if (!walletId) {
    errs.push({
      phase: 'wallet_tx',
      id: firebaseUidLabel,
      message: 'Wallet row missing after reconcile',
    });
    return 0;
  }

  let inserted = 0;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    for (const t of txs)
      try {
        const deterministicId = deterministicUuidFromString(
          `wallet:${walletId}:${t.id}:${userSupabaseId}`
        );

        const amount = coerceNumber(t.data.amount) ?? 0;
        const type = mapWalletTxType(t.data.type ?? t.data.direction ?? t.data.kind ?? t.data.sign);
        const description =
          (typeof t.data.description === 'string' ? t.data.description : null)?.slice?.(0, 2000) ??
          null;
        const reference = `${t.data.reference ?? t.data.ref ?? t.id}`.substring(0, 500);
        const service =
          (typeof t.data.service === 'string' ? t.data.service : `${t.data.service ?? ''}`).substring(
            0,
            120
          ) || null;

        const created =
          coerceIso(
            t.data.createdAt ?? t.data.timestamp ?? t.data.ts ?? t.data.created ?? t.data.date
          ) ?? new Date().toISOString();

        await client.query(
          `INSERT INTO public.wallet_transactions
            (id, wallet_id, user_id, amount, type, description, reference, service, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz)
           ON CONFLICT (id) DO NOTHING`,
          [deterministicId, walletId, userSupabaseId, amount, type, description, reference, service, created]
        );

        inserted++;
      } catch (e: unknown) {
        errs.push({
          phase: 'wallet_tx_row',
          id: `${firebaseUidLabel}/${t.id}`,
          message: e instanceof Error ? e.message : String(e),
        });
      }

    await client.query('COMMIT');
  } catch (e: unknown) {
    await client.query('ROLLBACK').catch(() => {});

    errs.push({
      phase: 'wallet_tx',
      id: firebaseUidLabel,
      message: e instanceof Error ? e.message : String(e),
    });

    inserted = 0;
  } finally {
    client.release();
  }

  return inserted;
}

function pickExtensionDocForRole(
  fx: FirebaseExportPayload,
  uid: string,
  pgRole: string
): ExportedDoc | undefined {
  if (/(^driver)/i.test(pgRole)) return fx.collectionDocs.drivers?.find((x) => x.id === uid);
  if (/(agent)/i.test(pgRole)) return fx.collectionDocs.agents?.find((x) => x.id === uid);
  if (/(handyman)/i.test(pgRole)) return fx.collectionDocs.handymen?.find((x) => x.id === uid);
  if (/(nanny)/i.test(pgRole)) return fx.collectionDocs.nannies?.find((x) => x.id === uid);
  if (/(cleaner)/i.test(pgRole)) return fx.collectionDocs.maids?.find((x) => x.id === uid);
  if (/(hotel)/i.test(pgRole)) return fx.collectionDocs.hotels?.find((x) => x.id === uid);
  return undefined;
}

/** Import one Firebase Auth user into Supabase + profile + extensions + wallet. */
export async function importSingleFirebaseAuthUser(opts: {
  supabaseAdmin: SupabaseClient;
  pool: Pool | null;
  payload: SerializedAuthUser;
  fx: FirebaseExportPayload;
  dryRun: boolean;
  errs: MigrationRowError[];
  adminDocs: ExportedDoc[];
}): Promise<{ supabaseUid?: string; skippedReason?: string }> {
  const { supabaseAdmin, pool, payload, fx, dryRun, errs, adminDocs } = opts;

  if (payload.disabled) return { skippedReason: 'disabled' };

  if (!payload.email?.trim()) {
    errs.push({ phase: 'auth:create', id: payload.uid, message: 'Missing email.' });
    return { skippedReason: 'no-email' };
  }

  const userDoc = pickFirestoreUserDoc(fx, payload.uid);
  const claimRoleRaw =
    `${payload.customClaims.role ?? payload.customClaims.Roles ?? ''}`.trim();
  const merged =
    `${
      (adminDocs.find((d) => d.id === payload.uid)?.data.role as string | undefined)?.trim?.() ||
      `${userDoc?.data.role ?? ''}`.trim() ||
      claimRoleRaw
    }`;
  const pgRole = mapToPgRole(merged !== '' ? merged : undefined);

  if (dryRun) return { supabaseUid: '__dry__' + payload.uid.slice(0, 8) };

  if (!pool) throw new Error('PostgreSQL pool is not configured (SUPABASE_DB_URL).');

  let finalUid: string | null = await lookupAuthUidByFirebaseOrEmail(pool, payload.uid, payload.email).catch(
    () => null
  );

  if (!finalUid) {
    const created = await withRetries('supabase:createUser', async () =>
      supabaseAdmin.auth.admin.createUser({
        email: payload.email!.trim(),
        email_confirm: true,
        phone: payload.phoneNumber || undefined,
        user_metadata: {
          role: pgRole,
          display_name: payload.displayName ?? payload.email,
          phone: payload.phoneNumber ?? undefined,
          firebase_uid: payload.uid,
          photo_url: payload.photoURL ?? undefined,
        },
        app_metadata: { provider: 'firebase_migration' },
      })
    );

    const errMsg = created.error
      ? `${created.error.name ?? ''} ${created.error.message ?? ''}`.trim()
      : '';

    if (created.data?.user?.id) finalUid = created.data.user.id;
    else if (/duplicate|already|registered|exists/i.test(errMsg || ''))
      finalUid =
        (await lookupAuthUidByFirebaseOrEmail(pool, payload.uid, payload.email).catch(() => null)) ?? null;

    if (!finalUid) {
      errs.push({
        phase: 'auth:create',
        id: payload.uid,
        message: errMsg || 'Unable to locate or create Supabase auth user.',
      });
      return { skippedReason: 'failure' };
    }
  }

  const extDoc = pickExtensionDocForRole(fx, payload.uid, pgRole);

  const row: Record<string, unknown> = {
    id: finalUid,
    email:
      typeof userDoc?.data.email === 'string' && userDoc.data.email.trim() !== ''
        ? userDoc.data.email.trim()
        : payload.email.trim(),
    display_name:
      ((typeof userDoc?.data.display_name === 'string' ? userDoc.data.display_name : null) ??
        (typeof userDoc?.data.displayName === 'string' ? userDoc.data.displayName : null)) ??
      payload.displayName ??
      payload.email!.trim(),
    first_name:
      (typeof userDoc?.data.first_name === 'string' ? userDoc.data.first_name : null) ??
      (typeof userDoc?.data.firstName === 'string' ? userDoc.data.firstName : null),
    last_name:
      (typeof userDoc?.data.last_name === 'string' ? userDoc.data.last_name : null) ??
      (typeof userDoc?.data.lastName === 'string' ? userDoc.data.lastName : null),
    phone:
      (typeof userDoc?.data.phone_number === 'string' ? userDoc.data.phone_number : null) ??
      (typeof userDoc?.data.phoneNumber === 'string' ? userDoc.data.phoneNumber : null) ??
      payload.phoneNumber ??
      null,
    photo_url:
      (typeof userDoc?.data.photo_url === 'string' ? userDoc.data.photo_url : null) ??
      (typeof userDoc?.data.photoURL === 'string' ? userDoc.data.photoURL : null) ??
      payload.photoURL ??
      null,
    role: pgRole,
    status: coerceStatus(
      userDoc?.data.accountStatus ?? userDoc?.data.status ?? userDoc?.data.state ?? 'pending'
    ),
  };

  await reconcileProfileRow(pool, row, dryRun, payload.uid, pgRole);
  await insertExtension(pool, pgRole, finalUid!, extDoc);

  const wb = fx.wallets.find((w) => w.walletId === payload.uid);
  await reconcileWallet(pool, finalUid!, wb);
  await reconcileWalletTransactionsForUser(
    pool,
    payload.uid,
    finalUid!,
    wb?.transactions ?? [],
    dryRun,
    errs
  );

  void adminDocs;
  return { supabaseUid: finalUid! };
}

/** Upsert `public.bookings` remapping Firebase UID string leaves via `UidMap`. */
export async function upsertBookingsFromFirestore(opts: {
  pool: Pool | null;
  uidMap: UidMap;
  bookings: ExportedDoc[];
  dryRun: boolean;
  errs: MigrationRowError[];
}): Promise<number> {
  const { pool, uidMap, bookings, dryRun, errs } = opts;
  let n = 0;
  if (!pool || dryRun) return bookings.length;

  const clone = <T>(o: T) => JSON.parse(JSON.stringify(o)) as T;

  for (const booking of bookings)
    try {
      const cloned = clone(booking.data);
      const mapped = uidMap.remapObject(cloned);

      const maybeUserFirebase =
        booking.data.customerId ??
        booking.data.userId ??
        booking.data.customer_uid ??
        booking.data.customer_id ??
        booking.data.customerUid;

      const supabaseUser =
        typeof maybeUserFirebase === 'string' ? (uidMap.get(maybeUserFirebase) ?? null) : null;

      await pool.query(
        `INSERT INTO public.bookings (id, user_id, data)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (id)
         DO UPDATE SET
           data = EXCLUDED.data,
           user_id = COALESCE(EXCLUDED.user_id, public.bookings.user_id),
           migrated_at = NOW()`,
        [booking.id, supabaseUser, JSON.stringify(mapped)]
      );

      n++;
    } catch (e: unknown) {
      errs.push({
        phase: 'bookings',
        id: booking.id,
        message: e instanceof Error ? e.message : String(e),
      });
    }

  return n;
}
