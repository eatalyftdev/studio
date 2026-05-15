#!/usr/bin/env node
/**
 * EataLyft Horizon — Firebase → Replit PostgreSQL Migrator
 * ─────────────────────────────────────────────────────────
 * Migrates all data from Firestore into the Replit-hosted PostgreSQL DB.
 * Uses Firebase UIDs directly as the profile primary key (TEXT, not UUID).
 *
 * WHAT IT MIGRATES
 *   Phase 1  — App Settings   (system/settings/* → public.app_settings)
 *   Phase 2  — Profiles       (/users → public.profiles)
 *   Phase 3  — Wallets        (/wallets → public.wallets)
 *   Phase 4  — Driver Ext.    (/drivers → public.driver_profiles)
 *   Phase 5  — Agent Ext.     (/agents → public.agent_profiles)
 *   Phase 6  — Handyman Ext.  (/handymen → public.handyman_profiles)
 *   Phase 7  — Nanny Ext.     (/nannies → public.nanny_profiles)
 *   Phase 8  — Maid Ext.      (/maids → public.nanny_profiles service_type=cleaning)
 *   Phase 9  — Hotel Ext.     (/hotels → public.hotel_profiles)
 *   Phase 10 — Vendor Ext.    (/vendors → public.vendor_profiles)
 *   Phase 11 — Audit Logs     (/audit_logs → public.audit_logs)
 *
 * USAGE
 *   node scripts/firebase-to-pg-migrator.js           # full live run
 *   node scripts/firebase-to-pg-migrator.js --dry-run  # preview counts only
 *   node scripts/firebase-to-pg-migrator.js --phase=2  # run a single phase
 *
 * REQUIREMENTS (set as Replit secrets or in .env.local)
 *   FIREBASE_SERVICE_ACCOUNT_KEY   — full JSON string of Firebase service account
 *   DATABASE_URL                   — Replit PostgreSQL connection string (auto-set)
 *
 *   OR alternatively, individual Firebase credentials:
 *   FB_PROJECT_ID, FB_CLIENT_EMAIL, FB_PRIVATE_KEY
 *
 * SAFETY
 *   All writes are SQL UPSERT → running multiple times is safe (idempotent).
 *   Errors are collected and printed in a final summary; the script never
 *   hard-crashes mid-run.
 */

'use strict';

const fs   = require('fs');
const path = require('path');

// ── Load .env.local if present ─────────────────────────────────────────────
function loadEnvFile() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let val   = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnvFile();

// ── CLI flags ──────────────────────────────────────────────────────────────
const args       = process.argv.slice(2);
const DRY_RUN    = args.includes('--dry-run');
const phaseArg   = args.find(a => a.startsWith('--phase='));
const ONLY_PHASE = phaseArg ? parseInt(phaseArg.split('=')[1], 10) : null;
const BATCH_SIZE = 100;

// ── Validate env ───────────────────────────────────────────────────────────
// Prefer Supabase direct connection; fall back to Replit's DATABASE_URL
const DATABASE_URL = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('❌  No database URL found. Set SUPABASE_DB_URL or DATABASE_URL.');
  process.exit(1);
}
const USE_SSL = !!process.env.SUPABASE_DB_URL;

// Resolve Firebase credentials — accept either the full JSON key or individual fields
let firebaseCred;
if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
  try {
    firebaseCred = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  } catch {
    console.error('❌  FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON.');
    process.exit(1);
  }
} else if (process.env.FB_PROJECT_ID && process.env.FB_CLIENT_EMAIL && process.env.FB_PRIVATE_KEY) {
  firebaseCred = {
    projectId:   process.env.FB_PROJECT_ID,
    clientEmail: process.env.FB_CLIENT_EMAIL,
    privateKey:  process.env.FB_PRIVATE_KEY.replace(/\\n/g, '\n'),
  };
} else {
  console.error('❌  Missing Firebase credentials.\n   Set FIREBASE_SERVICE_ACCOUNT_KEY (full JSON)\n   OR FB_PROJECT_ID + FB_CLIENT_EMAIL + FB_PRIVATE_KEY');
  process.exit(1);
}

// ── SDK init ───────────────────────────────────────────────────────────────
const admin = require('firebase-admin');
const { Pool } = require('pg');

if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert(firebaseCred) });
}
const db   = admin.firestore();
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: USE_SSL ? { rejectUnauthorized: false } : false,
});

// ── Shared helpers ─────────────────────────────────────────────────────────
const errors   = [];
const counters = {};

function counter(phase) {
  if (!counters[phase]) counters[phase] = { migrated: 0, skipped: 0, failed: 0 };
  return counters[phase];
}

const HR = '─'.repeat(60);
function logPhase(n, name) { console.log(`\n${HR}\n Phase ${n}: ${name}${DRY_RUN ? '  [DRY RUN]' : ''}\n${HR}`); }
function logOk(msg)        { console.log(`  ✓ ${msg}`); }
function logSkip(msg)      { console.log(`  ⊘ ${msg}`); }
function logInfo(msg)      { console.log(`  · ${msg}`); }
function logErr(msg)       { console.log(`  ✗ ${msg}`); }

function recordError(phase, id, err) {
  const message = err?.message || String(err);
  errors.push({ phase, id, message });
  logErr(`[${phase}] ${id}: ${message}`);
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

function toIso(v) {
  if (!v) return null;
  if (v?.toDate) return v.toDate().toISOString();
  if (v?.seconds) return new Date(v.seconds * 1000).toISOString();
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  return null;
}

function safeJson(v) {
  return JSON.parse(JSON.stringify(v ?? null, (_, val) => {
    if (val?.seconds !== undefined) return new Date(val.seconds * 1000).toISOString();
    return val;
  }));
}

async function fetchAll(collectionPath) {
  const snap = await db.collection(collectionPath).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function fetchDoc(docPath) {
  const snap = await db.doc(docPath).get();
  return snap.exists ? snap.data() : null;
}

/**
 * Load the Set of all profile IDs currently in the DB.
 * Used by extension-table phases to skip orphan rows (no parent profile).
 */
async function loadKnownProfileIds() {
  if (DRY_RUN) return new Set();
  const res = await pool.query('SELECT id FROM public.profiles');
  return new Set(res.rows.map(r => r.id));
}

/**
 * Upsert rows into the given table using raw SQL.
 * `conflictCol` is the column(s) to check for conflicts (e.g. 'id', 'user_id', 'key').
 * `rows` must be an array of plain objects; column names are taken from the first row.
 */
async function pgUpsert(table, rows, conflictCol = 'id') {
  if (rows.length === 0) return { migrated: 0, failed: 0 };
  let migrated = 0, failed = 0;

  for (const batch of chunk(rows, BATCH_SIZE)) {
    if (DRY_RUN) {
      logInfo(`[DRY] Would upsert ${batch.length} rows → ${table}`);
      migrated += batch.length;
      continue;
    }

    const cols = Object.keys(batch[0]);
    const setClauses = cols
      .filter(c => c !== conflictCol && !conflictCol.split(',').includes(c))
      .map(c => `"${c}" = EXCLUDED."${c}"`)
      .join(', ');

    for (const row of batch) {
      try {
        const values = cols.map(c => {
          const v = row[c];
          // Arrays need to be passed as PostgreSQL arrays
          if (Array.isArray(v)) return v;
          return v ?? null;
        });
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        const colList = cols.map(c => `"${c}"`).join(', ');
        const sql = `
          INSERT INTO public."${table}" (${colList})
          VALUES (${placeholders})
          ON CONFLICT (${conflictCol}) DO UPDATE SET ${setClauses}
        `;
        await pool.query(sql, values);
        migrated++;
      } catch (err) {
        recordError(table, row[conflictCol] || '?', err);
        failed++;
      }
    }
  }
  return { migrated, failed };
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 1 — App Settings
// ══════════════════════════════════════════════════════════════════════════
async function migrateSettings() {
  logPhase(1, 'App Settings  (system/settings/* → public.app_settings)');
  const c = counter('settings');

  const settingsDocs = [
    { path: 'system/settings/maintenance/main',    prefix: 'maintenance' },
    { path: 'system/settings/launch/countdown',    prefix: 'launch' },
    { path: 'system/settings/hero/config',         prefix: 'hero' },
    { path: 'system/settings/app_showcase/config', prefix: 'app_showcase' },
    { path: 'system/settings/frontend/config',     prefix: 'frontend' },
    { path: 'system/settings/tax/config',          prefix: 'tax' },
    { path: 'system/settings/finance/config',      prefix: 'finance' },
    { path: 'system/settings/rides/config',        prefix: 'rides' },
    { path: 'system/settings/parcels/config',      prefix: 'parcels' },
    { path: 'system/settings/proximity/config',    prefix: 'proximity' },
    { path: 'system/settings/payments/config',     prefix: 'payments' },
    { path: 'system/settings/bus/config',          prefix: 'bus' },
    { path: 'system/settings/loyalty/config',      prefix: 'loyalty' },
    { path: 'system/settings/commissions/rates',   prefix: 'commission' },
    { path: 'system/settings/seo/config',          prefix: 'seo' },
    { path: 'system/settings/email/config',        prefix: 'email' },
    { path: 'system/settings/third_party/config',  prefix: 'third_party' },
  ];

  const rows = [];
  for (const { path, prefix } of settingsDocs) {
    let data;
    try { data = await fetchDoc(path); } catch { data = null; }
    if (!data) { logSkip(`${path} (not found)`); continue; }

    for (const [field, value] of Object.entries(data)) {
      if (field === 'updatedAt' || field === 'updated_at') continue;
      rows.push({
        key:         `${prefix}_${field}`,
        value:       JSON.stringify(safeJson(value)),
        description: `Migrated from Firestore: ${path}.${field}`,
      });
    }
    logOk(`Mapped ${path} (${Object.keys(data).length} fields)`);
  }

  // Feature flags collection
  try {
    const featDocs = await fetchAll('system/settings/features');
    for (const doc of featDocs) {
      rows.push({
        key:         `feature_${doc.id}`,
        value:       JSON.stringify(doc.enabled ?? true),
        description: doc.description || `Feature flag: ${doc.id}`,
      });
    }
    if (featDocs.length) logOk(`Mapped ${featDocs.length} feature flags`);
  } catch { logSkip('system/settings/features (not found)'); }

  if (rows.length === 0) { logSkip('No settings docs found in Firestore'); return; }

  const { migrated, failed } = await pgUpsert('app_settings', rows, 'key');
  c.migrated += migrated; c.failed += failed;
  logOk(`Settings: ${migrated} rows upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 2 — Profiles  (/users → public.profiles)
// Firebase UIDs are used directly as the TEXT primary key.
// ══════════════════════════════════════════════════════════════════════════
async function migrateProfiles() {
  logPhase(2, 'Profiles  (/users → public.profiles)');
  const c    = counter('profiles');
  const docs = await fetchAll('users');
  logInfo(`Found ${docs.length} user documents`);

  const ROLE_MAP = {
    user: 'customer', customer: 'customer',
    driver: 'driver', agent: 'agent',
    handyman: 'handyman', nanny: 'nanny', cleaner: 'cleaner',
    maid: 'cleaner', hotel: 'hotel', hotel_manager: 'hotel',
    vendor: 'vendor', creator: 'creator', influencer: 'creator',
    dispatch: 'dispatch', accountant: 'accountant', ledger: 'accountant',
    admin: 'admin', superadmin: 'superadmin', agency: 'agency', sub_agent: 'agency',
  };

  const VALID_STATUSES = ['active', 'pending', 'suspended', 'incomplete'];

  const rows = [];
  for (const doc of docs) {
    const rawRole    = (doc.role || 'customer').toLowerCase();
    const mappedRole = ROLE_MAP[rawRole] || 'customer';
    const rawStatus  = (doc.status || 'active').toLowerCase();
    const status     = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'active';
    const displayName = doc.displayName || doc.name || [doc.firstName, doc.lastName].filter(Boolean).join(' ') || doc.email || '';
    rows.push({
      id:               doc.id,
      email:            doc.email || '',
      role:             mappedRole,
      display_name:     displayName,
      first_name:       doc.firstName  || doc.first_name  || '',
      last_name:        doc.lastName   || doc.last_name   || '',
      phone:            doc.phoneNumber || doc.phone       || '',
      photo_url:        doc.photoURL   || doc.photoUrl    || doc.photo_url || '',
      status:           status,
      created_by_admin: doc.createdByAdmin || doc.created_by_admin || false,
      firebase_uid:     doc.id,
      created_at:       toIso(doc.createdAt) || new Date().toISOString(),
      updated_at:       toIso(doc.updatedAt) || new Date().toISOString(),
    });
  }

  const { migrated, failed } = await pgUpsert('profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Profiles: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 3 — Wallets  (/wallets → public.wallets)
// ══════════════════════════════════════════════════════════════════════════
async function migrateWallets(knownIds) {
  logPhase(3, 'Wallets  (/wallets → public.wallets)');
  const c    = counter('wallets');
  const docs = await fetchAll('wallets');
  logInfo(`Found ${docs.length} wallet documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Wallet ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      user_id:    doc.id,
      balance:    typeof doc.balance === 'number' ? doc.balance : parseFloat(doc.balance  || '0') || 0,
      points:     typeof doc.points  === 'number' ? doc.points  : parseFloat(doc.points   || '0') || 0,
      currency:   doc.currency || 'XAF',
      status:     doc.status   || 'active',
      updated_at: toIso(doc.updatedAt) || new Date().toISOString(),
    });
  }

  const { migrated, failed } = await pgUpsert('wallets', rows, 'user_id');
  c.migrated += migrated; c.failed += failed;
  logOk(`Wallets: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 4 — Driver Profiles
// ══════════════════════════════════════════════════════════════════════════
async function migrateDrivers(knownIds) {
  logPhase(4, 'Driver Profiles  (/drivers → public.driver_profiles)');
  const c    = counter('drivers');
  const docs = await fetchAll('drivers');
  logInfo(`Found ${docs.length} driver documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Driver ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      id:             doc.id,
      vehicle_type:   doc.vehicleType   || doc.vehicle_type   || 'car',
      vehicle_model:  doc.vehicleModel  || doc.vehicle_model  || '',
      vehicle_plate:  doc.vehiclePlate  || doc.vehicle_plate  || doc.licensePlate || '',
      license_number: doc.licenseNumber || doc.license_number || '',
      is_available:   doc.isAvailable   ?? doc.is_available   ?? true,
      is_online:      doc.isOnline      ?? doc.is_online      ?? false,
      rating:         parseFloat(doc.rating || '5') || 5,
      total_trips:    parseInt(doc.totalTrips || doc.total_trips || '0', 10) || 0,
      is_verified:    doc.isVerified    ?? doc.is_verified    ?? false,
      account_status: doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  const { migrated, failed } = await pgUpsert('driver_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Drivers: ${migrated} upserted, ${c.skipped} orphans skipped, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 5 — Agent Profiles
// ══════════════════════════════════════════════════════════════════════════
async function migrateAgents(knownIds) {
  logPhase(5, 'Agent Profiles  (/agents → public.agent_profiles)');
  const c    = counter('agents');
  const docs = await fetchAll('agents');
  logInfo(`Found ${docs.length} agent documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Agent ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      id:               doc.id,
      vehicle_type:     doc.vehicleType  || doc.vehicle_type  || 'bike',
      vehicle_model:    doc.vehicleModel || doc.vehicle_model || '',
      vehicle_plate:    doc.vehiclePlate || doc.vehicle_plate || doc.licensePlate || '',
      region:           doc.region || '',
      city:             doc.city   || '',
      is_available:     doc.isAvailable      ?? doc.is_available      ?? true,
      is_online:        doc.isOnline         ?? doc.is_online         ?? false,
      rating:           parseFloat(doc.rating || '5') || 5,
      total_deliveries: parseInt(doc.totalDeliveries || doc.total_deliveries || '0', 10) || 0,
      is_verified:      doc.isVerified    ?? doc.is_verified    ?? false,
      account_status:   doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  const { migrated, failed } = await pgUpsert('agent_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Agents: ${migrated} upserted, ${c.skipped} orphans skipped, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 6 — Handyman Profiles
// ══════════════════════════════════════════════════════════════════════════
async function migrateHandymen(knownIds) {
  logPhase(6, 'Handyman Profiles  (/handymen → public.handyman_profiles)');
  const c    = counter('handymen');
  const docs = await fetchAll('handymen');
  logInfo(`Found ${docs.length} handyman documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Handyman ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      id:             doc.id,
      specialty:      doc.specialty    || doc.category    || 'General',
      skills:         Array.isArray(doc.skills) ? doc.skills : [],
      rate_per_hour:  parseFloat(doc.ratePerHour || doc.rate_per_hour || '0') || 0,
      address:        doc.address   || '',
      latitude:       parseFloat(doc.latitude  || doc.lat || '0') || null,
      longitude:      parseFloat(doc.longitude || doc.lng || '0') || null,
      is_available:   doc.isAvailable ?? doc.is_available ?? true,
      rating:         parseFloat(doc.rating || '0') || 0,
      total_jobs:     parseInt(doc.totalJobs || doc.total_jobs || '0', 10) || 0,
      is_verified:    doc.isVerified  ?? doc.is_verified  ?? false,
      account_status: doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  const { migrated, failed } = await pgUpsert('handyman_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Handymen: ${migrated} upserted, ${c.skipped} orphans skipped, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 7 — Nanny Profiles
// ══════════════════════════════════════════════════════════════════════════
async function migrateNannies(knownIds) {
  logPhase(7, 'Nanny Profiles  (/nannies → public.nanny_profiles)');
  const c    = counter('nannies');
  const docs = await fetchAll('nannies');
  logInfo(`Found ${docs.length} nanny documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Nanny ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      id:             doc.id,
      service_type:   'childcare',
      experience_yrs: parseInt(doc.experienceYears || doc.experience_yrs || '0', 10) || 0,
      languages:      Array.isArray(doc.languages) ? doc.languages : [],
      rate_per_hour:  parseFloat(doc.ratePerHour || doc.rate_per_hour || '0') || 0,
      address:        doc.address   || '',
      latitude:       parseFloat(doc.latitude  || doc.lat || '0') || null,
      longitude:      parseFloat(doc.longitude || doc.lng || '0') || null,
      is_available:   doc.isAvailable ?? doc.is_available ?? true,
      rating:         parseFloat(doc.rating || '0') || 0,
      total_jobs:     parseInt(doc.totalJobs || doc.total_jobs || '0', 10) || 0,
      is_verified:    doc.isVerified  ?? doc.is_verified  ?? false,
      account_status: doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  const { migrated, failed } = await pgUpsert('nanny_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Nannies: ${migrated} upserted, ${c.skipped} orphans skipped, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 8 — Maid/Cleaner Profiles (stored in nanny_profiles)
// ══════════════════════════════════════════════════════════════════════════
async function migrateMaids(knownIds) {
  logPhase(8, 'Cleaner Profiles  (/maids → public.nanny_profiles service_type=cleaning)');
  const c    = counter('maids');
  const docs = await fetchAll('maids').catch(() => []);
  logInfo(`Found ${docs.length} cleaner documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Cleaner ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      id:             doc.id,
      service_type:   'cleaning',
      experience_yrs: parseInt(doc.experienceYears || doc.experience_yrs || '0', 10) || 0,
      languages:      Array.isArray(doc.languages) ? doc.languages : [],
      rate_per_hour:  parseFloat(doc.ratePerHour || doc.rate_per_hour || '0') || 0,
      address:        doc.address   || '',
      latitude:       parseFloat(doc.latitude  || doc.lat || '0') || null,
      longitude:      parseFloat(doc.longitude || doc.lng || '0') || null,
      is_available:   doc.isAvailable ?? doc.is_available ?? true,
      rating:         parseFloat(doc.rating || '0') || 0,
      total_jobs:     parseInt(doc.totalJobs || doc.total_jobs || '0', 10) || 0,
      is_verified:    doc.isVerified  ?? doc.is_verified  ?? false,
      account_status: doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  if (rows.length === 0) { logSkip('No cleaner documents found'); return; }
  const { migrated, failed } = await pgUpsert('nanny_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Cleaners: ${migrated} upserted, ${c.skipped} orphans skipped, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 9 — Hotel Profiles
// ══════════════════════════════════════════════════════════════════════════
async function migrateHotels(knownIds) {
  logPhase(9, 'Hotel Profiles  (/hotels → public.hotel_profiles)');
  const c    = counter('hotels');
  const docs = await fetchAll('hotels').catch(() => []);
  logInfo(`Found ${docs.length} hotel documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Hotel ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      id:            doc.id,
      property_name: doc.propertyName || doc.property_name || doc.name || '',
      address:       doc.address   || '',
      city:          doc.city      || '',
      latitude:      parseFloat(doc.latitude  || doc.lat || '0') || null,
      longitude:     parseFloat(doc.longitude || doc.lng || '0') || null,
      star_rating:   parseInt(doc.starRating || doc.star_rating || '0', 10) || null,
      is_verified:   doc.isVerified ?? doc.is_verified ?? false,
      status:        doc.status || 'active',
    });
  }

  if (rows.length === 0) { logSkip('No hotel documents found'); return; }
  const { migrated, failed } = await pgUpsert('hotel_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Hotels: ${migrated} upserted, ${c.skipped} orphans skipped, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 10 — Vendor Profiles
// ══════════════════════════════════════════════════════════════════════════
async function migrateVendors(knownIds) {
  logPhase(10, 'Vendor Profiles  (/vendors → public.vendor_profiles)');
  const c    = counter('vendors');
  const docs = await fetchAll('vendors').catch(() => []);
  logInfo(`Found ${docs.length} vendor documents`);

  const rows = [];
  for (const doc of docs) {
    if (!DRY_RUN && !knownIds.has(doc.id)) {
      logSkip(`Vendor ${doc.id}: no parent profile (orphan — skipped)`);
      c.skipped++; continue;
    }
    rows.push({
      id:          doc.id,
      shop_name:   doc.shopName   || doc.shop_name   || doc.name || '',
      category:    doc.category   || '',
      address:     doc.address    || '',
      city:        doc.city       || '',
      latitude:    parseFloat(doc.latitude  || doc.lat || '0') || null,
      longitude:   parseFloat(doc.longitude || doc.lng || '0') || null,
      is_open:     doc.isOpen     ?? doc.is_open     ?? true,
      is_verified: doc.isVerified ?? doc.is_verified ?? false,
      rating:      parseFloat(doc.rating || '0') || 0,
    });
  }

  if (rows.length === 0) { logSkip('No vendor documents found'); return; }
  const { migrated, failed } = await pgUpsert('vendor_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Vendors: ${migrated} upserted, ${c.skipped} orphans skipped, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 11 — Audit Logs
// actor_id FK is nullable — if the actor has no profile row, set it to null
// rather than failing the whole insert.
// ══════════════════════════════════════════════════════════════════════════
async function migrateAuditLogs(knownIds) {
  logPhase(11, 'Audit Logs  (/audit_logs → public.audit_logs)');
  const c    = counter('audit_logs');
  const docs = await fetchAll('audit_logs').catch(() => []);
  logInfo(`Found ${docs.length} audit log documents`);

  let nulledActors = 0;
  const rows = [];
  for (const doc of docs) {
    const rawActorId = doc.actorId || doc.actor_id || null;
    // Null out actor_id if the referenced profile doesn't exist in our DB
    const safeActorId = (!DRY_RUN && rawActorId && !knownIds.has(rawActorId))
      ? (nulledActors++, null)
      : rawActorId;

    rows.push({
      id:          doc.id,
      action:      doc.action      || 'unknown',
      actor_id:    safeActorId,
      target_id:   doc.targetId    || doc.target_id    || null,
      target_type: doc.targetType  || doc.target_type  || null,
      details:     JSON.stringify(safeJson(doc.details || {})),
      created_at:  toIso(doc.createdAt) || new Date().toISOString(),
    });
  }

  if (nulledActors > 0) logInfo(`Nulled actor_id on ${nulledActors} log(s) (actor not in profiles)`);
  if (rows.length === 0) { logSkip('No audit log documents found'); return; }
  const { migrated, failed } = await pgUpsert('audit_logs', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Audit logs: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════════════════
async function main() {
  console.log('\n🚀  EataLyft — Firebase → Replit PostgreSQL Migrator');
  console.log(`    Mode: ${DRY_RUN ? 'DRY RUN (no writes)' : 'LIVE'}`);
  if (ONLY_PHASE) console.log(`    Running phase ${ONLY_PHASE} only`);
  console.log('');

  // Test DB connection
  try {
    await pool.query('SELECT 1');
    logOk('PostgreSQL connection successful');
  } catch (err) {
    console.error('❌  Cannot connect to PostgreSQL:', err.message);
    process.exit(1);
  }

  // Phase 1 & 2 run first; then we snapshot known profile IDs so
  // all extension-table phases can guard against orphan FK violations.
  const phase1And2 = [
    [1, () => migrateSettings()],
    [2, () => migrateProfiles()],
  ];
  for (const [num, fn] of phase1And2) {
    if (ONLY_PHASE && num !== ONLY_PHASE) continue;
    try { await fn(); }
    catch (err) { recordError(`phase-${num}`, 'fatal', err); }
  }

  // Load every profile ID now in the DB (empty Set in dry-run mode)
  let knownIds = new Set();
  if (!ONLY_PHASE || ONLY_PHASE >= 3) {
    try { knownIds = await loadKnownProfileIds(); logInfo(`Loaded ${knownIds.size} known profile IDs`); }
    catch (e) { logErr(`Could not load profile IDs: ${e.message}`); }
  }

  const remainingPhases = [
    [3,  (ids) => migrateWallets(ids)  ],
    [4,  (ids) => migrateDrivers(ids)  ],
    [5,  (ids) => migrateAgents(ids)   ],
    [6,  (ids) => migrateHandymen(ids) ],
    [7,  (ids) => migrateNannies(ids)  ],
    [8,  (ids) => migrateMaids(ids)    ],
    [9,  (ids) => migrateHotels(ids)   ],
    [10, (ids) => migrateVendors(ids)  ],
    [11, (ids) => migrateAuditLogs(ids)],
  ];

  for (const [num, fn] of remainingPhases) {
    if (ONLY_PHASE && num !== ONLY_PHASE) continue;
    try { await fn(knownIds); }
    catch (err) { recordError(`phase-${num}`, 'fatal', err); }
  }

  // ── Final summary ────────────────────────────────────────────────────
  console.log(`\n${'═'.repeat(60)}`);
  console.log(' Migration Summary');
  console.log(`${'═'.repeat(60)}`);

  let totalMigrated = 0, totalFailed = 0;
  for (const [phase, c] of Object.entries(counters)) {
    console.log(`  ${phase.padEnd(16)} migrated=${c.migrated}  skipped=${c.skipped}  failed=${c.failed}`);
    totalMigrated += c.migrated;
    totalFailed   += c.failed;
  }
  console.log(`${'─'.repeat(60)}`);
  console.log(`  TOTAL              migrated=${totalMigrated}  failed=${totalFailed}`);

  if (errors.length > 0) {
    console.log(`\n⚠️  ${errors.length} error(s) encountered:`);
    for (const e of errors.slice(0, 20)) {
      console.log(`   [${e.phase}] ${e.id}: ${e.message}`);
    }
    if (errors.length > 20) console.log(`   … and ${errors.length - 20} more`);
  }

  console.log(totalFailed === 0 ? '\n✅  Migration complete!\n' : '\n⚠️  Migration complete with errors. Check output above.\n');

  await pool.end();
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
