#!/usr/bin/env node
/**
 * EataLyft Horizon — Firebase → Supabase One-Click Migrator
 * ──────────────────────────────────────────────────────────
 * Migrates all user-profile data from Firestore to Supabase.
 *
 * WHAT IT MIGRATES
 *   Phase 1 — App Settings   (system/settings/* → public.app_settings)
 *   Phase 2 — Auth Users     (Firebase Auth → Supabase Auth, stores firebase_uid)
 *   Phase 3 — Profiles       (/users → public.profiles)
 *   Phase 4 — Wallets        (/wallets → public.wallets)
 *   Phase 5 — Driver Ext.    (/drivers → public.driver_profiles)
 *   Phase 6 — Agent Ext.     (/agents → public.agent_profiles)
 *   Phase 7 — Handyman Ext.  (/handymen → public.handyman_profiles)
 *   Phase 8 — Nanny Ext.     (/nannies → public.nanny_profiles)
 *   Phase 9 — Maid Ext.      (/maids → public.nanny_profiles [service_type='cleaning'])
 *   Phase 10 — Hotel Ext.    (/hotels → public.hotel_profiles)
 *   Phase 11 — Vendor Ext.   (/vendors → public.vendor_profiles)
 *   Phase 12 — Audit Logs    (/audit_logs → public.audit_logs)
 *
 * USAGE
 *   node scripts/firebase-to-supabase-migrator.js          # live run
 *   node scripts/firebase-to-supabase-migrator.js --dry-run # preview only
 *   node scripts/firebase-to-supabase-migrator.js --phase=3  # single phase
 *   node scripts/firebase-to-supabase-migrator.js --skip-auth # skip auth creation
 *
 * REQUIREMENTS
 *   .env.local (or environment) must have:
 *     FB_PROJECT_ID, FB_CLIENT_EMAIL, FB_PRIVATE_KEY
 *     SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)
 *     SUPABASE_SERVICE_ROLE_KEY
 *
 * SAFETY
 *   - All Supabase writes are UPSERT → re-running is idempotent.
 *   - Auth users that already exist in Supabase are skipped gracefully.
 *   - Errors are collected and printed in a final summary — the script
 *     never hard-crashes mid-run; it continues and reports at the end.
 */

'use strict';

// ── Load env from .env.local (works without dotenv installed) ──────────────
const fs   = require('fs');
const path = require('path');

function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnv();

// ── CLI flags ──────────────────────────────────────────────────────────────
const args       = process.argv.slice(2);
const DRY_RUN    = args.includes('--dry-run');
const SKIP_AUTH  = args.includes('--skip-auth');
const phaseArg   = args.find(a => a.startsWith('--phase='));
const ONLY_PHASE = phaseArg ? parseInt(phaseArg.split('=')[1], 10) : null;
const BATCH_SIZE = 50;

// ── Validate required env ──────────────────────────────────────────────────
const REQUIRED = ['FB_PROJECT_ID', 'FB_CLIENT_EMAIL', 'FB_PRIVATE_KEY'];
const SB_URL   = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY   = process.env.SUPABASE_SERVICE_ROLE_KEY;

const missing = REQUIRED.filter(k => !process.env[k]);
if (!SB_URL)  missing.push('SUPABASE_URL');
if (!SB_KEY)  missing.push('SUPABASE_SERVICE_ROLE_KEY');
if (missing.length) {
  console.error('❌  Missing required environment variables:\n  ' + missing.join('\n  '));
  process.exit(1);
}

// ── SDK init ───────────────────────────────────────────────────────────────
const admin          = require('firebase-admin');
const { createClient } = require('@supabase/supabase-js');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId:   process.env.FB_PROJECT_ID,
      clientEmail: process.env.FB_CLIENT_EMAIL,
      privateKey:  process.env.FB_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });
}

const fbAuth = admin.auth();
const db     = admin.firestore();
const sb     = createClient(SB_URL, SB_KEY);

// ── Helpers ────────────────────────────────────────────────────────────────

const errors   = [];  // { phase, id, message }
const counters = {};  // { phaseName: { migrated, skipped, failed } }

function counter(phase) {
  if (!counters[phase]) counters[phase] = { migrated: 0, skipped: 0, failed: 0 };
  return counters[phase];
}

function log(msg)         { console.log(msg); }
function logPhase(n, name){ console.log(`\n${'─'.repeat(60)}\n Phase ${n}: ${name}${DRY_RUN ? '  [DRY RUN]' : ''}\n${'─'.repeat(60)}`); }
function logOk(msg)       { console.log(`  ✓ ${msg}`); }
function logSkip(msg)     { console.log(`  ⊘ ${msg}`); }
function logErr(msg)      { console.log(`  ✗ ${msg}`); }
function logInfo(msg)     { console.log(`  · ${msg}`); }

function recordError(phase, id, err) {
  const message = err?.message || String(err);
  errors.push({ phase, id, message });
  logErr(`[${phase}] ${id}: ${message}`);
}

/** Chunk an array into batches of size n */
function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/** Normalise a Firestore Timestamp / seconds-object / Date / string → ISO string or null */
function toIso(v) {
  if (!v) return null;
  if (v?.toDate) return v.toDate().toISOString();
  if (v?.seconds) return new Date(v.seconds * 1000).toISOString();
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  return null;
}

/** Fetch all docs from a Firestore collection, return array of { id, ...data } */
async function fetchAll(collectionPath) {
  const snap = await db.collection(collectionPath).get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Fetch a single Firestore document.
 * Returns the data object or null if it doesn't exist.
 */
async function fetchDoc(docPath) {
  const snap = await db.doc(docPath).get();
  return snap.exists ? snap.data() : null;
}

/** Batch-upsert rows to Supabase.  Returns { migrated, failed } counts. */
async function sbUpsert(table, rows, conflictCol = 'id') {
  let migrated = 0, failed = 0;
  for (const batch of chunk(rows, BATCH_SIZE)) {
    if (DRY_RUN) {
      logInfo(`[DRY] Would upsert ${batch.length} rows → ${table}`);
      migrated += batch.length;
      continue;
    }
    const { error } = await sb.from(table).upsert(batch, { onConflict: conflictCol });
    if (error) {
      failed += batch.length;
      batch.forEach(r => recordError(table, r[conflictCol] || '?', error));
    } else {
      migrated += batch.length;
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

  // Every known settings sub-collection + document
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

    // Flatten each top-level field into its own app_settings row
    for (const [field, value] of Object.entries(data)) {
      if (field === 'updatedAt' || field === 'updated_at') continue;
      const key = `${prefix}_${field}`;
      // Convert Firestore Timestamps inside the value
      const safeVal = JSON.parse(JSON.stringify(value, (_, v) => {
        if (v?.seconds !== undefined) return new Date(v.seconds * 1000).toISOString();
        return v;
      }));
      rows.push({
        key,
        value: JSON.stringify(safeVal),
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
        key: `feature_${doc.id}`,
        value: JSON.stringify(doc.enabled ?? true),
        description: doc.description || `Feature flag: ${doc.id}`,
      });
    }
    if (featDocs.length) logOk(`Mapped ${featDocs.length} feature flags`);
  } catch { logSkip('system/settings/features (not found)'); }

  if (rows.length === 0) { logSkip('No settings docs found in Firestore'); return; }

  const { migrated, failed } = await sbUpsert('app_settings', rows, 'key');
  c.migrated += migrated; c.failed += failed;
  logOk(`Settings: ${migrated} rows upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 2 — Auth Users (Firebase Auth → Supabase Auth)
// ══════════════════════════════════════════════════════════════════════════

/**
 * Returns a map of firebaseUid → supabaseUid for all migrated users.
 * Used by later phases to look up the correct Supabase UUID.
 */
async function migrateAuthUsers() {
  logPhase(2, 'Auth Users  (Firebase Auth → Supabase Auth)');
  const c       = counter('auth');
  const uidMap  = {};  // firebaseUid → supabaseUid

  if (SKIP_AUTH) {
    logSkip('Skipped (--skip-auth flag)');
    logInfo('uid mapping will be attempted from profiles.firebase_uid in Supabase');
    // Reconstruct from existing Supabase profiles
    const { data } = await sb.from('profiles').select('id, firebase_uid').not('firebase_uid','is',null);
    for (const row of data ?? []) uidMap[row.firebase_uid] = row.id;
    return uidMap;
  }

  // List all Firebase Auth users (handles pagination automatically)
  let nextPageToken;
  const fbUsers = [];
  do {
    const result = await fbAuth.listUsers(1000, nextPageToken);
    fbUsers.push(...result.users);
    nextPageToken = result.pageToken;
  } while (nextPageToken);

  logInfo(`Found ${fbUsers.length} Firebase Auth users`);

  for (const fbUser of fbUsers) {
    if (DRY_RUN) {
      logInfo(`[DRY] Would migrate auth user: ${fbUser.email} (${fbUser.uid})`);
      uidMap[fbUser.uid] = `dry-run-${fbUser.uid}`;
      c.migrated++;
      continue;
    }

    try {
      // Try to create the auth user in Supabase
      const { data: created, error: createErr } = await sb.auth.admin.createUser({
        email:         fbUser.email,
        email_confirm: true,
        user_metadata: {
          role:         fbUser.customClaims?.role || 'customer',
          firebase_uid: fbUser.uid,
          display_name: fbUser.displayName || fbUser.email,
          phone:        fbUser.phoneNumber || '',
          photo_url:    fbUser.photoURL    || '',
        },
      });

      if (createErr) {
        // If user already exists in Supabase, look them up by email
        if (createErr.message?.includes('already registered') ||
            createErr.message?.includes('already exists') ||
            createErr.code === 'email_exists') {
          const { data: { users } } = await sb.auth.admin.listUsers();
          const existing = users.find(u => u.email === fbUser.email);
          if (existing) {
            uidMap[fbUser.uid] = existing.id;
            // Ensure firebase_uid is stored
            await sb.from('profiles').upsert({
              id: existing.id,
              firebase_uid: fbUser.uid,
            }, { onConflict: 'id' });
            logSkip(`Auth: ${fbUser.email} already in Supabase → mapped`);
            c.skipped++;
          } else {
            throw createErr;
          }
        } else {
          throw createErr;
        }
      } else {
        uidMap[fbUser.uid] = created.user.id;
        logOk(`Auth: ${fbUser.email} → ${created.user.id}`);
        c.migrated++;
      }
    } catch (err) {
      recordError('auth', fbUser.uid, err);
      c.failed++;
    }
  }

  logOk(`Auth: ${c.migrated} created, ${c.skipped} already existed, ${c.failed} failed`);
  return uidMap;
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 3 — Profiles  (/users → public.profiles)
// ══════════════════════════════════════════════════════════════════════════

async function migrateProfiles(uidMap) {
  logPhase(3, 'Profiles  (/users → public.profiles)');
  const c    = counter('profiles');
  const docs = await fetchAll('users');
  logInfo(`Found ${docs.length} user documents`);

  const ROLE_MAP = {
    user: 'customer', customer: 'customer',
    driver: 'driver', agent: 'agent',
    handyman: 'handyman', nanny: 'nanny', cleaner: 'cleaner',
    maid: 'cleaner',                        // legacy key
    hotel: 'hotel', hotel_manager: 'hotel', // legacy key
    vendor: 'vendor',
    creator: 'creator', influencer: 'creator', // legacy key
    dispatch: 'dispatch',
    accountant: 'accountant', ledger: 'accountant',
    admin: 'admin', superadmin: 'superadmin',
    agency: 'agency', sub_agent: 'agency',
  };

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid || sbUid.startsWith('dry-run-')) {
      if (!DRY_RUN) { logSkip(`Profile ${doc.id}: no Supabase auth uid (skipping)`); c.skipped++; continue; }
    }
    const rawRole  = (doc.role || 'customer').toLowerCase();
    const mappedRole = ROLE_MAP[rawRole] || 'customer';
    const displayName = doc.displayName || doc.name || [doc.firstName, doc.lastName].filter(Boolean).join(' ') || doc.email || '';
    rows.push({
      id:               sbUid || `dry-${doc.id}`,
      email:            doc.email || '',
      role:             mappedRole,
      display_name:     displayName,
      first_name:       doc.firstName || doc.first_name || '',
      last_name:        doc.lastName  || doc.last_name  || '',
      phone:            doc.phoneNumber || doc.phone || '',
      photo_url:        doc.photoURL || doc.photoUrl || doc.photo_url || '',
      status:           doc.status || 'active',
      created_by_admin: doc.createdByAdmin || doc.created_by_admin || false,
      firebase_uid:     doc.id,
      created_at:       toIso(doc.createdAt) || new Date().toISOString(),
      updated_at:       toIso(doc.updatedAt) || new Date().toISOString(),
    });
  }

  const { migrated, failed } = await sbUpsert('profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Profiles: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 4 — Wallets  (/wallets → public.wallets)
// ══════════════════════════════════════════════════════════════════════════

async function migrateWallets(uidMap) {
  logPhase(4, 'Wallets  (/wallets → public.wallets)');
  const c    = counter('wallets');
  const docs = await fetchAll('wallets');
  logInfo(`Found ${docs.length} wallet documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { logSkip(`Wallet ${doc.id}: no uid mapping`); c.skipped++; continue; }
    rows.push({
      user_id:    sbUid || `dry-${doc.id}`,
      balance:    typeof doc.balance === 'number'  ? doc.balance  : parseFloat(doc.balance  || '0') || 0,
      points:     typeof doc.points  === 'number'  ? doc.points   : parseFloat(doc.points   || '0') || 0,
      currency:   doc.currency || 'XAF',
      status:     doc.status   || 'active',
      updated_at: toIso(doc.updatedAt) || new Date().toISOString(),
    });
  }

  const { migrated, failed } = await sbUpsert('wallets', rows, 'user_id');
  c.migrated += migrated; c.failed += failed;
  logOk(`Wallets: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 5 — Driver Profiles  (/drivers → public.driver_profiles)
// ══════════════════════════════════════════════════════════════════════════

async function migrateDrivers(uidMap) {
  logPhase(5, 'Driver Profiles  (/drivers → public.driver_profiles)');
  const c    = counter('drivers');
  const docs = await fetchAll('drivers');
  logInfo(`Found ${docs.length} driver documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { c.skipped++; continue; }
    rows.push({
      id:             sbUid || `dry-${doc.id}`,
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

  const { migrated, failed } = await sbUpsert('driver_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Drivers: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 6 — Agent Profiles  (/agents → public.agent_profiles)
// ══════════════════════════════════════════════════════════════════════════

async function migrateAgents(uidMap) {
  logPhase(6, 'Agent Profiles  (/agents → public.agent_profiles)');
  const c    = counter('agents');
  const docs = await fetchAll('agents');
  logInfo(`Found ${docs.length} agent documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { c.skipped++; continue; }
    rows.push({
      id:               sbUid || `dry-${doc.id}`,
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

  const { migrated, failed } = await sbUpsert('agent_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Agents: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 7 — Handyman Profiles  (/handymen → public.handyman_profiles)
// ══════════════════════════════════════════════════════════════════════════

async function migrateHandymen(uidMap) {
  logPhase(7, 'Handyman Profiles  (/handymen → public.handyman_profiles)');
  const c    = counter('handymen');
  const docs = await fetchAll('handymen');
  logInfo(`Found ${docs.length} handyman documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { c.skipped++; continue; }
    rows.push({
      id:             sbUid || `dry-${doc.id}`,
      specialty:      doc.specialty    || doc.category       || 'General',
      skills:         Array.isArray(doc.skills) ? doc.skills  : [],
      rate_per_hour:  parseFloat(doc.ratePerHour || doc.rate_per_hour || '0') || 0,
      address:        doc.address || '',
      latitude:       parseFloat(doc.latitude  || '0') || null,
      longitude:      parseFloat(doc.longitude || '0') || null,
      is_available:   doc.isAvailable  ?? doc.is_available  ?? true,
      is_online:      doc.isOnline     ?? doc.is_online     ?? false,
      rating:         parseFloat(doc.rating || '0') || 0,
      total_jobs:     parseInt(doc.totalJobs || doc.total_jobs || '0', 10) || 0,
      is_verified:    doc.isVerified   ?? doc.is_verified   ?? false,
      account_status: doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  const { migrated, failed } = await sbUpsert('handyman_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Handymen: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 8 — Nanny Profiles  (/nannies → public.nanny_profiles)
// ══════════════════════════════════════════════════════════════════════════

async function migrateNannies(uidMap) {
  logPhase(8, 'Nanny Profiles  (/nannies → public.nanny_profiles)');
  const c    = counter('nannies');
  const docs = await fetchAll('nannies');
  logInfo(`Found ${docs.length} nanny documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { c.skipped++; continue; }
    rows.push({
      id:             sbUid || `dry-${doc.id}`,
      service_type:   doc.serviceType || doc.service_type || 'childcare',
      experience_yrs: parseInt(doc.experienceYrs || doc.experience_yrs || '0', 10) || 0,
      languages:      Array.isArray(doc.languages) ? doc.languages : [],
      rate_per_hour:  parseFloat(doc.ratePerHour || doc.rate_per_hour || '0') || 0,
      address:        doc.address || '',
      latitude:       parseFloat(doc.latitude  || '0') || null,
      longitude:      parseFloat(doc.longitude || '0') || null,
      is_available:   doc.isAvailable  ?? doc.is_available  ?? true,
      rating:         parseFloat(doc.rating || '0') || 0,
      total_jobs:     parseInt(doc.totalJobs || doc.total_jobs || '0', 10) || 0,
      is_verified:    doc.isVerified   ?? doc.is_verified   ?? false,
      account_status: doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  const { migrated, failed } = await sbUpsert('nanny_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Nannies: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 9 — Maid Profiles  (/maids → public.nanny_profiles [cleaning])
// ══════════════════════════════════════════════════════════════════════════

async function migrateMaids(uidMap) {
  logPhase(9, 'Maid/Cleaner Profiles  (/maids → public.nanny_profiles service_type=cleaning)');
  const c    = counter('maids');
  const docs = await fetchAll('maids');
  logInfo(`Found ${docs.length} maid documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { c.skipped++; continue; }
    rows.push({
      id:             sbUid || `dry-${doc.id}`,
      service_type:   'cleaning',
      experience_yrs: parseInt(doc.experienceYrs || doc.experience_yrs || '0', 10) || 0,
      languages:      Array.isArray(doc.languages) ? doc.languages : [],
      rate_per_hour:  parseFloat(doc.ratePerHour || doc.rate_per_hour || '0') || 0,
      address:        doc.address || '',
      latitude:       parseFloat(doc.latitude  || '0') || null,
      longitude:      parseFloat(doc.longitude || '0') || null,
      is_available:   doc.isAvailable  ?? doc.is_available  ?? true,
      rating:         parseFloat(doc.rating || '0') || 0,
      total_jobs:     parseInt(doc.totalJobs || doc.total_jobs || '0', 10) || 0,
      is_verified:    doc.isVerified   ?? doc.is_verified   ?? false,
      account_status: doc.accountStatus || doc.account_status || doc.status || 'pending_approval',
    });
  }

  // Upsert into nanny_profiles (conflict on id — maid and nanny share the table)
  const { migrated, failed } = await sbUpsert('nanny_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Maids: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 10 — Hotel Profiles  (/hotels → public.hotel_profiles)
// ══════════════════════════════════════════════════════════════════════════

async function migrateHotels(uidMap) {
  logPhase(10, 'Hotel Profiles  (/hotels → public.hotel_profiles)');
  const c    = counter('hotels');
  const docs = await fetchAll('hotels');
  logInfo(`Found ${docs.length} hotel documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { c.skipped++; continue; }
    rows.push({
      id:            sbUid || `dry-${doc.id}`,
      property_name: doc.hotelName || doc.property_name || doc.name || '',
      address:       doc.address   || '',
      city:          doc.city      || '',
      latitude:      parseFloat(doc.latitude  || '0') || null,
      longitude:     parseFloat(doc.longitude || '0') || null,
      star_rating:   parseInt(doc.starRating || doc.star_rating || '3', 10) || 3,
      is_verified:   doc.isVerified ?? doc.is_verified ?? false,
      status:        doc.status || 'active',
    });
  }

  const { migrated, failed } = await sbUpsert('hotel_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Hotels: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 11 — Vendor Profiles  (/vendors → public.vendor_profiles)
// ══════════════════════════════════════════════════════════════════════════

async function migrateVendors(uidMap) {
  logPhase(11, 'Vendor Profiles  (/vendors → public.vendor_profiles)');
  const c    = counter('vendors');
  const docs = await fetchAll('vendors');
  logInfo(`Found ${docs.length} vendor documents`);

  const rows = [];
  for (const doc of docs) {
    const sbUid = uidMap[doc.id];
    if (!sbUid && !DRY_RUN) { c.skipped++; continue; }
    rows.push({
      id:          sbUid || `dry-${doc.id}`,
      shop_name:   doc.shopName || doc.shop_name || doc.name || doc.businessName || '',
      category:    doc.category || doc.cuisine   || '',
      address:     doc.address  || '',
      city:        doc.city     || '',
      latitude:    parseFloat(doc.latitude  || '0') || null,
      longitude:   parseFloat(doc.longitude || '0') || null,
      is_open:     doc.isOpen   ?? doc.is_open   ?? true,
      is_verified: doc.isVerified ?? doc.is_verified ?? false,
      rating:      parseFloat(doc.rating || '0') || 0,
    });
  }

  const { migrated, failed } = await sbUpsert('vendor_profiles', rows);
  c.migrated += migrated; c.failed += failed;
  logOk(`Vendors: ${migrated} upserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// PHASE 12 — Audit Logs  (/audit_logs → public.audit_logs)
// ══════════════════════════════════════════════════════════════════════════

async function migrateAuditLogs(uidMap) {
  logPhase(12, 'Audit Logs  (/audit_logs → public.audit_logs)');
  const c    = counter('audit_logs');

  let docs;
  try { docs = await fetchAll('audit_logs'); }
  catch { logSkip('audit_logs collection not found'); return; }

  logInfo(`Found ${docs.length} audit log documents`);

  const rows = [];
  for (const doc of docs) {
    const actorUid = doc.actorId ? (uidMap[doc.actorId] || null) : null;
    rows.push({
      action:      doc.action      || 'unknown',
      actor_id:    actorUid,
      target_id:   doc.targetId   || doc.target_id   || null,
      target_type: doc.targetType || doc.target_type || null,
      details:     doc.details    || null,
      created_at:  toIso(doc.createdAt) || new Date().toISOString(),
    });
  }

  const { migrated, failed } = await sbUpsert('audit_logs', rows.map(r => ({ ...r, id: undefined })));
  c.migrated += migrated; c.failed += failed;
  logOk(`Audit logs: ${migrated} inserted, ${failed} failed`);
}

// ══════════════════════════════════════════════════════════════════════════
// SUMMARY REPORT
// ══════════════════════════════════════════════════════════════════════════

function printSummary(startMs) {
  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log('\n' + '═'.repeat(60));
  console.log(' MIGRATION SUMMARY' + (DRY_RUN ? '  [DRY RUN — no data written]' : ''));
  console.log('═'.repeat(60));

  let totalMigrated = 0, totalFailed = 0, totalSkipped = 0;
  for (const [phase, c] of Object.entries(counters)) {
    const tag = c.failed ? '✗' : '✓';
    console.log(`  ${tag}  ${phase.padEnd(16)} migrated=${c.migrated}  skipped=${c.skipped}  failed=${c.failed}`);
    totalMigrated += c.migrated;
    totalFailed   += c.failed;
    totalSkipped  += c.skipped;
  }

  console.log('─'.repeat(60));
  console.log(`     TOTAL           migrated=${totalMigrated}  skipped=${totalSkipped}  failed=${totalFailed}`);
  console.log(`     Elapsed: ${elapsed}s`);

  if (errors.length > 0) {
    console.log('\n⚠  ERRORS (' + errors.length + '):');
    for (const e of errors) {
      console.log(`   [${e.phase}] ${e.id}: ${e.message}`);
    }
  }

  if (!DRY_RUN && totalFailed === 0) {
    console.log('\n✅  Migration complete!');
    console.log('   Next steps:');
    console.log('   1. Enable Realtime on tables in Supabase Dashboard → Database → Replication');
    console.log('   2. Test a login flow on the app — users must use "Forgot Password" to set a Supabase password');
    console.log('   3. Verify wallet balances match by cross-referencing a sample of /wallets docs');
    console.log('   4. Update app code to use Supabase client for auth and data reads');
  } else if (DRY_RUN) {
    console.log('\n  Dry run complete — re-run without --dry-run to write data.');
  } else {
    console.log(`\n⚠  Migration finished with ${totalFailed} errors — review the list above.`);
  }

  console.log('═'.repeat(60) + '\n');
}

// ══════════════════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════════════════

async function main() {
  const startMs = Date.now();

  console.log('═'.repeat(60));
  console.log(' EataLyft — Firebase → Supabase Migrator');
  console.log(` Mode: ${DRY_RUN ? 'DRY RUN (preview only)' : 'LIVE WRITE'}`);
  console.log(` Firebase project: ${process.env.FB_PROJECT_ID}`);
  console.log(` Supabase URL:     ${SB_URL}`);
  if (ONLY_PHASE) console.log(` Running phase:   ${ONLY_PHASE} only`);
  if (SKIP_AUTH)  console.log(` Auth migration:  SKIPPED`);
  console.log('═'.repeat(60));

  let uidMap = {};

  const phases = [
    { n: 1,  fn: () => migrateSettings()              },
    { n: 2,  fn: async () => { uidMap = await migrateAuthUsers(); } },
    { n: 3,  fn: () => migrateProfiles(uidMap)        },
    { n: 4,  fn: () => migrateWallets(uidMap)         },
    { n: 5,  fn: () => migrateDrivers(uidMap)         },
    { n: 6,  fn: () => migrateAgents(uidMap)          },
    { n: 7,  fn: () => migrateHandymen(uidMap)        },
    { n: 8,  fn: () => migrateNannies(uidMap)         },
    { n: 9,  fn: () => migrateMaids(uidMap)           },
    { n: 10, fn: () => migrateHotels(uidMap)          },
    { n: 11, fn: () => migrateVendors(uidMap)         },
    { n: 12, fn: () => migrateAuditLogs(uidMap)       },
  ];

  for (const phase of phases) {
    if (ONLY_PHASE && phase.n !== ONLY_PHASE) continue;
    // Phase 2 must always run before phases 3–12 so uidMap is populated.
    // If user passes --phase=5, also run phase 2 first to build uidMap.
    if (ONLY_PHASE && ONLY_PHASE > 2 && phase.n === ONLY_PHASE) {
      if (Object.keys(uidMap).length === 0) {
        log('\n  · Building UID map from Supabase (--skip-auth implied for single-phase run)...');
        const { data } = await sb.from('profiles').select('id, firebase_uid').not('firebase_uid','is',null);
        for (const row of data ?? []) uidMap[row.firebase_uid] = row.id;
        log(`  · UID map: ${Object.keys(uidMap).length} entries loaded from existing profiles`);
      }
    }
    try {
      await phase.fn();
    } catch (err) {
      console.error(`\n❌  Phase ${phase.n} crashed:`, err.message);
      errors.push({ phase: `phase-${phase.n}`, id: 'crash', message: err.message });
    }
  }

  printSummary(startMs);
  process.exit(errors.length > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('\n❌  Fatal error:', err);
  process.exit(1);
});
