/**
 * migrate.ts — EataLyft Firebase → Supabase migration engine.
 *
 * Storage phase (11) is intentionally skipped — files should be migrated
 * separately using the Supabase Storage API or rclone/gsutil directly.
 *
 * Usage:
 *   npx ts-node --project scripts/tsconfig.json scripts/migrate.ts --dry-run
 *   npx ts-node --project scripts/tsconfig.json scripts/migrate.ts
 *   npx ts-node --project scripts/tsconfig.json scripts/migrate.ts --phase 5
 *   npx ts-node --project scripts/tsconfig.json scripts/migrate.ts --send-emails
 */
import { config } from "dotenv";
config();

import fs from "fs";
import {
  listAllAuthUsers,
  getAllDocs,
  getAllSubDocs,
  countCollection,
  toTimestamp,
  safeStr,
  safeNum,
  safeBool,
} from "./firebase-export";
import {
  getSupabase,
  upsertBatch,
  upsertOne,
  createAuthUser,
  profileExistsByFirebaseUid,
  checkTablesExist,
  seedSuperAdmin,
  generateRecoveryLink,
} from "./supabase-import";
import { loadUidMap, saveUidMap, resolveUid, UidMap } from "./uid-map";
import { runValidation, saveMigrationReport } from "./validator";

// ── CLI flags ─────────────────────────────────────────────────
const args = process.argv.slice(2);
const DRY_RUN      = args.includes("--dry-run");
const SEND_EMAILS  = args.includes("--send-emails");
const SINGLE_PHASE = (() => {
  const i = args.indexOf("--phase");
  return i >= 0 && args[i + 1] ? parseInt(args[i + 1]!) : null;
})();

// ── State files ───────────────────────────────────────────────
const PROGRESS_FILE = "scripts/migration_progress.json";
const ERRORS_FILE   = "scripts/migration_errors.json";
let progress: Record<string, boolean> = {};
let errors: Array<{ phase: string; id: string; error: string }> = [];
const stats: Record<string, number> = {};

function loadProgress() {
  if (fs.existsSync(PROGRESS_FILE)) progress = JSON.parse(fs.readFileSync(PROGRESS_FILE, "utf8"));
  if (fs.existsSync(ERRORS_FILE))   errors   = JSON.parse(fs.readFileSync(ERRORS_FILE, "utf8"));
}

function saveProgress() {
  if (!DRY_RUN) {
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
    fs.writeFileSync(ERRORS_FILE,   JSON.stringify(errors, null, 2));
  }
}

function isComplete(phase: string) { return progress[phase] === true; }
function markComplete(phase: string) { progress[phase] = true; saveProgress(); }

function logError(phase: string, id: string, err: unknown) {
  errors.push({ phase, id, error: String(err) });
  console.error(`    ✗ [${phase}] ${id}: ${err}`);
  saveProgress();
}

function addStat(k: string, n: number) { stats[k] = (stats[k] ?? 0) + n; }

async function withRetry<T>(fn: () => Promise<T>, attempts = 3, delay = 600): Promise<T> {
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); }
    catch (err) {
      if (i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, delay * Math.pow(2, i)));
    }
  }
  throw new Error("retry exhausted");
}

function log(msg: string) { console.log(msg); }

function phaseHeader(n: number | string, title: string) {
  log(`\n${"─".repeat(60)}\nPhase ${n} — ${title}${DRY_RUN ? " [DRY RUN]" : ""}\n${"─".repeat(60)}`);
}

// ════════════════════════════════════════════════════════════
// PHASE 0 — PREFLIGHT
// ════════════════════════════════════════════════════════════
async function phase0() {
  phaseHeader(0, "Preflight checks");

  const required = ["NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","FB_PROJECT_ID","FB_CLIENT_EMAIL","FB_PRIVATE_KEY"];
  const missing  = required.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing env vars: ${missing.join(", ")}`);
  log("  ✓ Environment variables present");

  const { missing: missingTables } = await checkTablesExist();
  if (missingTables.length) throw new Error(`Missing Supabase tables: ${missingTables.join(", ")}. Run: psql $SUPABASE_DB_URL < scripts/supabase-schema.sql`);
  log("  ✓ All required Supabase tables exist");

  const { error: sbError } = await getSupabase().from("profiles").select("id").limit(1);
  if (sbError) throw new Error(`Supabase connection failed: ${sbError.message}`);
  log("  ✓ Supabase connection OK");

  const collections = ["users","drivers","agents","handymen","nannies","hotels","vendors","agencies","rides","parcels","bus","food_orders","wallets","chats"];
  log("\n  Firestore collection counts:");
  for (const col of collections) {
    try { const n = await countCollection(col); log(`    ${col}: ${n}`); stats[`firestore_${col}`] = n; }
    catch { log(`    ${col}: (error reading)`); }
  }

  const fbUsers = await listAllAuthUsers();
  log(`\n  Firebase Auth users: ${fbUsers.length}`);
  stats.firebase_auth_users = fbUsers.length;

  log("\n  ⚠  Phase 11 (Storage) is disabled in this build.");
  log("     Migrate files separately using rclone, gsutil, or the Supabase dashboard.");

  markComplete("0");
}

// ════════════════════════════════════════════════════════════
// PHASE 1 — AUTH USERS → Supabase Auth + uid_map
// The handle_new_auth_user trigger auto-creates profile + wallet.
// ════════════════════════════════════════════════════════════
async function phase1(): Promise<UidMap> {
  phaseHeader(1, "Firebase Auth → Supabase Auth");

  const uidMap  = loadUidMap();

  // ── Purge stale dry-run placeholders ─────────────────────
  // A previous --dry-run wrote "dry-run-{fbUid}" values into uid_map.json.
  // These are not valid UUIDs and will corrupt every downstream upsert.
  // Strip them now so those users are re-processed properly.
  let purged = 0;
  for (const [fbUid, pgId] of Object.entries(uidMap)) {
    if (typeof pgId === "string" && pgId.startsWith("dry-run-")) {
      delete uidMap[fbUid];
      purged++;
    }
  }
  if (purged > 0) {
    log(`  ⚠  Purged ${purged} stale dry-run placeholder(s) from uid_map — they will be resolved to real UUIDs now.`);
    saveUidMap(uidMap);
  }

  // Pre-load all existing Supabase Auth users once (avoid N×1 list calls)
  const { data: sbAuthData } = await getSupabase().auth.admin.listUsers({ perPage: 1000 });
  const sbUsersByEmail = new Map<string, string>(
    (sbAuthData?.users ?? []).map((u: { id: string; email?: string }) => [u.email ?? "", u.id])
  );

  const users   = await listAllAuthUsers();
  log(`  Firebase Auth users: ${users.length}`);
  let created = 0, skipped = 0;

  for (const user of users) {
    // Already mapped to a real UUID — skip
    if (uidMap[user.uid]) { skipped++; continue; }

    // Already in Supabase profiles (previous partial live run)
    const existingId = await profileExistsByFirebaseUid(user.uid);
    if (existingId) { uidMap[user.uid] = existingId; skipped++; continue; }

    // Already in Supabase Auth by email (created outside this script)
    if (user.email && sbUsersByEmail.has(user.email)) {
      const realId = sbUsersByEmail.get(user.email)!;
      uidMap[user.uid] = realId;
      // Ensure firebase_uid is stamped on the profile
      if (!DRY_RUN) {
        await upsertOne("profiles", { id: realId, firebase_uid: user.uid }).catch(() => {});
      }
      skipped++;
      continue;
    }

    if (!user.email) { logError("phase1", user.uid, "no email — skipped"); continue; }

    if (!DRY_RUN) {
      try {
        const supabaseId = await withRetry(() =>
          createAuthUser({
            email: user.email!,
            firebaseUid: user.uid,
            role: (user.customClaims?.role as string) ?? "customer",
            displayName: user.displayName,
            phone: user.phoneNumber,
            emailConfirm: true,
          })
        );
        uidMap[user.uid] = supabaseId;

        // Patch profile with firebase_uid + extra fields (trigger sets basics)
        await withRetry(() =>
          upsertOne("profiles", {
            id: supabaseId,
            firebase_uid: user.uid,
            display_name: user.displayName ?? null,
            photo_url: user.photoURL ?? null,
            status: user.disabled ? "suspended" : "active",
          })
        );
        created++;
      } catch (err) {
        // createAuthUser failed — user may already exist in Supabase Auth.
        // Use the pre-loaded email map instead of a second listUsers call.
        const existingId = user.email ? sbUsersByEmail.get(user.email) : undefined;
        if (existingId) {
          uidMap[user.uid] = existingId;
          await upsertOne("profiles", { id: existingId, firebase_uid: user.uid }).catch(() => {});
          skipped++;
        } else {
          logError("phase1", user.uid, err);
        }
      }
    } else {
      // Dry run: do NOT write placeholder values — leave unmapped so a live
      // run starts clean. Just log what would happen.
      log(`  [DRY] ${user.email} → (would create or map Supabase auth user)`);
      created++;
    }

    if ((created + skipped) % 50 === 0) {
      saveUidMap(uidMap);
      log(`  … ${created + skipped} / ${users.length}`);
    }
  }

  saveUidMap(uidMap);
  log(`  ✓ Created: ${created}, Skipped/Existing: ${skipped}`);
  addStat("auth_users_created", created);

  // ── Profile backfill ─────────────────────────────────────
  // Users that were "skipped" already exist in Supabase Auth but may
  // have no profile row (trigger never fired for pre-existing accounts).
  // Upsert a minimal profile for every uid_map entry that lacks one.
  if (!DRY_RUN) {
    log("  Backfilling missing profiles…");
    const { data: existingProfiles } = await getSupabase()
      .from("profiles")
      .select("id");
    const existingIds = new Set((existingProfiles ?? []).map((p: { id: string }) => p.id));

    // UUID v4 pattern — skip any value that isn't a real UUID
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    let backfilled = 0;
    for (const fbUser of users) {
      const pgId = uidMap[fbUser.uid];
      if (!pgId || !UUID_RE.test(pgId) || existingIds.has(pgId)) continue;
      try {
        await withRetry(() =>
          upsertOne("profiles", {
            id:           pgId,
            firebase_uid: fbUser.uid,
            display_name: fbUser.displayName ?? null,
            photo_url:    fbUser.photoURL ?? null,
            email:        fbUser.email ?? null,
            phone:        fbUser.phoneNumber ?? null,
            role:         (fbUser.customClaims?.role as string) ?? "customer",
            status:       fbUser.disabled ? "suspended" : "active",
          })
        );
        backfilled++;
      } catch (err) { logError("phase1/backfill", fbUser.uid, err); }
    }
    log(`  ✓ Profiles backfilled: ${backfilled}`);
    addStat("profiles_backfilled", backfilled);
  } else {
    log(`  [DRY] Backfill skipped in dry-run mode (no uid_map written)`);
  }

  markComplete("1");
  return uidMap;
}

// ════════════════════════════════════════════════════════════
// PHASE 2 — PROFILES + ROLE EXTENSION TABLES
// ════════════════════════════════════════════════════════════
async function phase2(uidMap: UidMap) {
  phaseHeader(2, "Profiles + role extension tables");

  // Upsert profiles from /users collection (upsert ensures rows exist even if
  // the Supabase trigger never fired for pre-existing Auth accounts)
  const users = await getAllDocs("users");
  for (const { id: fbUid, data } of users) {
    const pgId = resolveUid(uidMap, fbUid)
      ?? resolveUid(uidMap, safeStr(data.uid) ?? "")
      ?? resolveUid(uidMap, safeStr(data.auth_uid) ?? "")
      ?? resolveUid(uidMap, safeStr(data.userId) ?? "");
    if (!pgId || DRY_RUN) continue;
    try {
      await upsertOne("profiles", {
        id:           pgId,
        firebase_uid: fbUid,
        display_name: safeStr(data.displayName ?? data.name),
        phone:        safeStr(data.phone ?? data.phoneNumber),
        custom_uid:   safeStr(data.customUid ?? data.uid_custom),
        photo_url:    safeStr(data.photoURL ?? data.photo_url),
      });
    } catch (err) { logError("phase2/users", fbUid, err); }
  }
  log(`  ✓ /users upserted: ${users.length}`);

  const roleCollections = [
    { col: "drivers",  table: "driver_profiles",  role: "driver",   extra: (d: Record<string, unknown>) => ({ vehicle_type: d.vehicleType, vehicle_plate: d.plate ?? d.vehiclePlate, is_available: safeBool(d.isAvailable), rating: safeNum(d.rating), total_rides: safeNum(d.totalRides), is_verified: safeBool(d.isVerified) }) },
    { col: "agents",   table: "agent_profiles",   role: "agent",    extra: (d: Record<string, unknown>) => ({ agency_name: d.agencyName, station: d.station, is_available: safeBool(d.isAvailable), rating: safeNum(d.rating) }) },
    { col: "handymen", table: "handyman_profiles", role: "handyman", extra: (d: Record<string, unknown>) => ({ services: d.services ?? [], experience_yrs: safeNum(d.experienceYrs), rate_per_hour: safeNum(d.ratePerHour), is_available: safeBool(d.isAvailable), rating: safeNum(d.rating) }) },
    { col: "nannies",  table: "nanny_profiles",   role: "nanny",    extra: (d: Record<string, unknown>) => ({ services: d.services ?? [], experience_yrs: safeNum(d.experienceYrs), rate_per_hour: safeNum(d.ratePerHour), is_available: safeBool(d.isAvailable), rating: safeNum(d.rating) }) },
  ];

  for (const { col, table, role, extra } of roleCollections) {
    const docs = await getAllDocs(col);
    let done = 0;
    for (const { id: fbUid, data } of docs) {
      // Try every field that might hold the auth UID
      const pgId = resolveUid(uidMap, fbUid)
        ?? resolveUid(uidMap, safeStr(data.auth_uid) ?? "")
        ?? resolveUid(uidMap, safeStr(data.uid) ?? "")
        ?? resolveUid(uidMap, safeStr(data.userId) ?? "")
        ?? resolveUid(uidMap, safeStr(data.user_id) ?? "");
      if (!pgId) { logError(`phase2/${col}`, fbUid, "uid not in map — check auth_uid/uid/userId fields on this doc"); continue; }
      if (!DRY_RUN) {
        try {
          await getSupabase().from("profiles").update({ role }).eq("id", pgId);
          await upsertOne(table, { id: pgId, ...extra(data) });
          done++;
        } catch (err) { logError(`phase2/${col}`, fbUid, err); }
      } else done++;
    }
    log(`  ✓ ${col} → ${table}: ${done}`);
    addStat(`phase2_${col}`, done);
  }

  markComplete("2");
}

// ════════════════════════════════════════════════════════════
// PHASE 3 — OPERATIONAL ROLES
// ════════════════════════════════════════════════════════════
async function phase3(uidMap: UidMap) {
  phaseHeader(3, "Operational roles");

  const ops = [
    { col: "admins",      table: "admin_profiles",      role: "admin",      extra: (d: Record<string, unknown>) => ({ permissions: d.permissions ?? [], is_super: safeBool(d.isSuper) }) },
    { col: "accountants", table: "accountant_profiles", role: "accountant", extra: () => ({}) },
    { col: "dispatchers", table: "dispatcher_profiles", role: "dispatch",   extra: () => ({}) },
    { col: "sub_agents",  table: "sub_agent_profiles",  role: "sub_agent",  extra: (d: Record<string, unknown>) => ({ agency_id: resolveUid(uidMap, safeStr(d.agencyId)), station_id: resolveUid(uidMap, safeStr(d.stationId)), is_active: safeBool(d.isActive ?? true) }) },
    { col: "influencers", table: "influencer_profiles", role: "influencer", extra: (d: Record<string, unknown>) => ({ referral_code: safeStr(d.referralCode), total_referrals: safeNum(d.totalReferrals) ?? 0, tier: safeStr(d.tier) ?? "bronze" }) },
  ];

  for (const { col, table, role, extra } of ops) {
    const docs = await getAllDocs(col).catch(() => []);
    let done = 0;
    for (const { id: fbUid, data } of docs) {
      const pgId = resolveUid(uidMap, fbUid)
        ?? resolveUid(uidMap, safeStr(data.auth_uid) ?? "")
        ?? resolveUid(uidMap, safeStr(data.uid) ?? "")
        ?? resolveUid(uidMap, safeStr(data.userId) ?? "")
        ?? resolveUid(uidMap, safeStr(data.user_id) ?? "");
      if (!pgId) { logError(`phase3/${col}`, fbUid, "uid not in map — check auth_uid/uid/userId fields on this doc"); continue; }
      if (!DRY_RUN) {
        try {
          await getSupabase().from("profiles").update({ role }).eq("id", pgId);
          await upsertOne(table, { id: pgId, ...extra(data) });
          done++;
        } catch (err) { logError(`phase3/${col}`, fbUid, err); }
      } else done++;
    }
    log(`  ✓ ${col} → ${table}: ${done}`);
  }

  markComplete("3");
}

// ════════════════════════════════════════════════════════════
// PHASE 4 — AGENCIES + FLEET
// ════════════════════════════════════════════════════════════
async function phase4(uidMap: UidMap) {
  phaseHeader(4, "Agencies + fleet");

  const agencies = await getAllDocs("agencies").catch(() => []);
  for (const { id: fbId, data } of agencies) {
    const pgId = resolveUid(uidMap, fbId) ?? resolveUid(uidMap, safeStr(data.auth_uid) ?? "");
    if (!pgId) { logError("phase4/agencies", fbId, "uid not in map"); continue; }
    if (!DRY_RUN) {
      try {
        await getSupabase().from("profiles").update({ role: "agency_owner" }).eq("id", pgId);
        await upsertOne("agency_profiles", {
          id: pgId,
          agency_name: safeStr(data.name ?? data.agencyName),
          region:      safeStr(data.region),
          custom_uid:  safeStr(data.customUid),
          is_active:   safeBool(data.isActive ?? true),
          created_at:  toTimestamp(data.createdAt) ?? new Date().toISOString(),
        });
      } catch (err) { logError("phase4/agencies", fbId, err); }
    }
  }
  log(`  ✓ agencies: ${agencies.length}`);

  const stations = await getAllSubDocs("agencies", "stations").catch(() => []);
  const stationRows = stations.map(({ parentId, id, data }) => ({
    id,
    agency_id: resolveUid(uidMap, parentId) ?? parentId,
    name:      safeStr(data.name),
    city:      safeStr(data.city),
    address:   safeStr(data.address),
    is_active: safeBool(data.isActive ?? true),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("agency_stations", stationRows); addStat("stations", r.inserted); }
  log(`  ✓ agency_stations: ${stationRows.length}`);

  const invites = await getAllDocs("agencyInvites").catch(() => []);
  const inviteRows = invites.map(({ id, data }) => ({
    id,
    agency_id:  resolveUid(uidMap, safeStr(data.agencyId)),
    email:      safeStr(data.email),
    role:       safeStr(data.role) ?? "sub_agent",
    status:     safeStr(data.status) ?? "pending",
    created_by: resolveUid(uidMap, safeStr(data.createdBy)),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("agency_invites", inviteRows); }
  log(`  ✓ agency_invites: ${inviteRows.length}`);

  markComplete("4");
}

// ════════════════════════════════════════════════════════════
// PHASE 5 — FINANCIAL
// ════════════════════════════════════════════════════════════
async function phase5(uidMap: UidMap) {
  phaseHeader(5, "Financial");

  // Sync wallet balances (trigger already created wallets in phase 1)
  const wallets = await getAllDocs("wallets").catch(() => []);
  for (const { id: fbUid, data } of wallets) {
    const pgId = resolveUid(uidMap, fbUid);
    if (!pgId || DRY_RUN) continue;
    await getSupabase()
      .from("wallets")
      .update({ balance: safeNum(data.balance) ?? 0, points: safeNum(data.points) ?? 0 })
      .eq("user_id", pgId);
  }
  log(`  ✓ wallet balances synced: ${wallets.length}`);

  const txSub = await getAllSubDocs("wallets", "transactions").catch(() => []);
  const txTop = await getAllDocs("transactions").catch(() => []);

  const txRows = [
    ...txSub.map(({ parentId, id, data }) => ({
      id,
      wallet_id:   resolveUid(uidMap, parentId),
      user_id:     resolveUid(uidMap, parentId),
      type:        safeStr(data.type) ?? "credit",
      amount:      safeNum(data.amount) ?? 0,
      currency:    safeStr(data.currency) ?? "XAF",
      description: safeStr(data.description),
      reference:   safeStr(data.reference),
      created_at:  toTimestamp(data.createdAt) ?? new Date().toISOString(),
    })),
    ...txTop.map(({ id, data }) => ({
      id,
      wallet_id:   resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
      user_id:     resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
      type:        safeStr(data.type) ?? "credit",
      amount:      safeNum(data.amount) ?? 0,
      currency:    safeStr(data.currency) ?? "XAF",
      description: safeStr(data.description),
      reference:   safeStr(data.reference),
      created_at:  toTimestamp(data.createdAt) ?? new Date().toISOString(),
    })),
  ];
  if (!DRY_RUN) { const r = await upsertBatch("wallet_transactions", txRows); addStat("wallet_transactions", r.inserted); }
  log(`  ✓ wallet_transactions: ${txRows.length}`);

  const payouts = await getAllDocs("payout_requests").catch(() => []);
  const payoutRows = payouts.map(({ id, data }) => ({
    id,
    user_id:    resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    amount:     safeNum(data.amount) ?? 0,
    method:     safeStr(data.method),
    status:     safeStr(data.status) ?? "pending",
    note:       safeStr(data.note),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("payout_requests", payoutRows); addStat("payout_requests", r.inserted); }
  log(`  ✓ payout_requests: ${payoutRows.length}`);

  markComplete("5");
}

// ════════════════════════════════════════════════════════════
// PHASE 6 — VERTICALS
// ════════════════════════════════════════════════════════════
async function phase6(uidMap: UidMap) {
  phaseHeader(6, "Verticals (rides, parcels, bus, food, hotels, jobs)");

  const rides = await getAllDocs("rides").catch(() => []);
  const rideRows = rides.map(({ id, data }) => ({
    id,
    custom_uid:            safeStr(data.customUid),
    user_id:               resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    driver_id:             resolveUid(uidMap, safeStr(data.driverId ?? data.driver_id)),
    pickup_address:        safeStr(data.pickupAddress),
    pickup_lat:            safeNum(data.pickupLat),
    pickup_lng:            safeNum(data.pickupLng),
    dropoff_address:       safeStr(data.dropoffAddress),
    dropoff_lat:           safeNum(data.dropoffLat),
    dropoff_lng:           safeNum(data.dropoffLng),
    route_distance_meters: safeNum(data.routeDistanceMeters),
    route_duration_secs:   safeNum(data.routeDurationSecs),
    route_polyline:        safeStr(data.routePolyline),
    fare_xaf:              safeNum(data.fareXaf ?? data.fare),
    status:                safeStr(data.status) ?? "pending",
    created_at:            toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at:            toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("rides", rideRows); addStat("rides", r.inserted); }
  log(`  ✓ rides: ${rideRows.length}`);

  const parcels = await getAllDocs("parcels").catch(() => []);
  const parcelRows = parcels.map(({ id, data }) => ({
    id,
    custom_uid:            safeStr(data.customUid),
    user_id:               resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    agent_id:              resolveUid(uidMap, safeStr(data.agentId)),
    pickup_address:        safeStr(data.pickupAddress),
    dropoff_address:       safeStr(data.dropoffAddress),
    route_distance_meters: safeNum(data.routeDistanceMeters),
    route_duration_secs:   safeNum(data.routeDurationSecs),
    distance_fare_xaf:     safeNum(data.distanceFareXaf),
    base_fare_xaf:         safeNum(data.baseFareXaf),
    status:                safeStr(data.status) ?? "pending",
    created_at:            toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at:            toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("parcels", parcelRows); addStat("parcels", r.inserted); }
  log(`  ✓ parcels: ${parcelRows.length}`);

  const trips = await getAllDocs("trips").catch(() => []);
  const tripRows = trips.map(({ id, data }) => ({
    id,
    agency_id:    resolveUid(uidMap, safeStr(data.agencyId)),
    origin:       safeStr(data.origin),
    destination:  safeStr(data.destination),
    departure_at: toTimestamp(data.departureAt ?? data.departure),
    arrival_at:   toTimestamp(data.arrivalAt ?? data.arrival),
    total_seats:  safeNum(data.totalSeats),
    booked_seats: safeNum(data.bookedSeats) ?? 0,
    price_xaf:    safeNum(data.priceXaf ?? data.price),
    status:       safeStr(data.status) ?? "scheduled",
    created_at:   toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at:   toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("bus_trips", tripRows); addStat("bus_trips", r.inserted); }
  log(`  ✓ bus_trips: ${tripRows.length}`);

  const busBks = await getAllDocs("bus").catch(() => []);
  const busRows = busBks.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid ?? data.ticketRef),
    user_id:    resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    trip_id:    safeStr(data.tripId ?? data.trip_id),
    agency_id:  resolveUid(uidMap, safeStr(data.agencyId)) ?? safeStr(data.agencyId),
    seat_count: safeNum(data.seatCount) ?? 1,
    total_xaf:  safeNum(data.totalXaf ?? data.total),
    status:     safeStr(data.status) ?? "pending",
    checked_in: safeBool(data.checkedIn),
    qr_code:    safeStr(data.qrCode),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("bus_bookings", busRows); addStat("bus_bookings", r.inserted); }
  log(`  ✓ bus_bookings: ${busRows.length}`);

  const foodOrders = await getAllDocs("food_orders").catch(() => []);
  const foodRows = foodOrders.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid),
    user_id:    resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    vendor_id:  resolveUid(uidMap, safeStr(data.vendorId)) ?? safeStr(data.vendorId),
    agent_id:   resolveUid(uidMap, safeStr(data.agentId)),
    items:      data.items ?? [],
    total_xaf:  safeNum(data.totalXaf ?? data.total) ?? 0,
    status:     safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("food_orders", foodRows); addStat("food_orders", r.inserted); }
  log(`  ✓ food_orders: ${foodRows.length}`);

  const vendors = await getAllDocs("vendors").catch(() => []);
  for (const { id: fbId, data } of vendors) {
    const pgId = resolveUid(uidMap, fbId) ?? fbId;
    if (!DRY_RUN) {
      try {
        await upsertOne("vendors", {
          id:        pgId,
          name:      safeStr(data.name),
          type:      safeStr(data.type),
          address:   safeStr(data.address),
          city:      safeStr(data.city),
          is_open:   safeBool(data.isOpen ?? true),
          cover_url: safeStr(data.coverUrl),
          rating:    safeNum(data.rating),
        });
      } catch (err) { logError("phase6/vendors", fbId, err); }
    }
  }
  const menu = await getAllDocs("menu").catch(() => []);
  const menuRows = menu.map(({ id, data }) => ({
    id,
    vendor_id:    resolveUid(uidMap, safeStr(data.vendorId)) ?? safeStr(data.vendorId),
    name:         safeStr(data.name) ?? "",
    description:  safeStr(data.description),
    price_xaf:    safeNum(data.priceXaf ?? data.price),
    category:     safeStr(data.category),
    image_url:    safeStr(data.imageUrl),
    is_available: safeBool(data.isAvailable ?? true),
  }));
  if (!DRY_RUN) { await upsertBatch("menu_items", menuRows); }
  log(`  ✓ vendors: ${vendors.length}, menu_items: ${menuRows.length}`);

  const hotels = await getAllDocs("hotels").catch(() => []);
  for (const { id: fbId, data } of hotels) {
    const pgId = resolveUid(uidMap, fbId) ?? fbId;
    if (!DRY_RUN) {
      try {
        await upsertOne("hotels", {
          id:          pgId,
          name:        safeStr(data.name),
          address:     safeStr(data.address),
          city:        safeStr(data.city),
          star_rating: safeNum(data.starRating),
          cover_url:   safeStr(data.coverUrl),
          is_active:   safeBool(data.isActive ?? true),
        });
      } catch (err) { logError("phase6/hotels", fbId, err); }
    }
  }
  const rooms = await getAllDocs("rooms").catch(() => []);
  const roomRows = rooms.map(({ id, data }) => ({
    id,
    hotel_id:     resolveUid(uidMap, safeStr(data.hotelId)) ?? safeStr(data.hotelId),
    name:         safeStr(data.name),
    type:         safeStr(data.type),
    price_xaf:    safeNum(data.priceXaf ?? data.price) ?? 0,
    capacity:     safeNum(data.capacity),
    is_available: safeBool(data.isAvailable ?? true),
    images:       data.images ?? [],
  }));
  if (!DRY_RUN) { await upsertBatch("hotel_rooms", roomRows); }

  const hotelBks = await getAllDocs("hotel_bookings").catch(() => []);
  const hotelBkRows = hotelBks.map(({ id, data }) => ({
    id,
    custom_uid:   safeStr(data.customUid),
    user_id:      resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    hotel_id:     resolveUid(uidMap, safeStr(data.hotelId)) ?? safeStr(data.hotelId),
    room_id:      safeStr(data.roomId),
    check_in:     safeStr(data.checkIn),
    check_out:    safeStr(data.checkOut),
    total_amount: safeNum(data.totalAmount ?? data.total),
    status:       safeStr(data.status) ?? "pending",
    created_at:   toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at:   toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("hotel_bookings", hotelBkRows); }
  log(`  ✓ hotels: ${hotels.length}, rooms: ${roomRows.length}, hotel_bookings: ${hotelBkRows.length}`);

  const hJobs = await getAllDocs("handyman_jobs").catch(() => []);
  const nJobs = await getAllDocs("nanny_jobs").catch(() => []);
  const jobRows = [
    ...hJobs.map(({ id, data }) => ({ id, service_type: "handyman", user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)), provider_id: resolveUid(uidMap, safeStr(data.providerId ?? data.handymanId)), custom_uid: safeStr(data.customUid), description: safeStr(data.description), address: safeStr(data.address), scheduled_at: toTimestamp(data.scheduledAt), status: safeStr(data.status) ?? "open", price_xaf: safeNum(data.priceXaf ?? data.price), created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(), updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString() })),
    ...nJobs.map(({ id, data }) => ({ id, service_type: "nanny",    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)), provider_id: resolveUid(uidMap, safeStr(data.providerId ?? data.nannyId)),    custom_uid: safeStr(data.customUid), description: safeStr(data.description), address: safeStr(data.address), scheduled_at: toTimestamp(data.scheduledAt), status: safeStr(data.status) ?? "open", price_xaf: safeNum(data.priceXaf ?? data.price), created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(), updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString() })),
  ];
  if (!DRY_RUN) { const r = await upsertBatch("service_jobs", jobRows); addStat("service_jobs", r.inserted); }
  log(`  ✓ service_jobs: ${jobRows.length}`);

  markComplete("6");
}

// ════════════════════════════════════════════════════════════
// PHASE 7 — COMMS & CONTENT
// ════════════════════════════════════════════════════════════
async function phase7(uidMap: UidMap) {
  phaseHeader(7, "Comms & content");

  const chats = await getAllDocs("chats").catch(() => []);
  const chatRows = chats.map(({ id, data }) => ({
    id,
    participants: ((data.participants ?? []) as string[]).map((u) => resolveUid(uidMap, u) ?? u),
    entity_type:  safeStr(data.entityType),
    entity_id:    safeStr(data.entityId),
    last_message: safeStr(data.lastMessage),
    last_msg_at:  toTimestamp(data.lastMsgAt),
    created_at:   toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("chats", chatRows); addStat("chats", r.inserted); }

  const msgs = await getAllSubDocs("chats", "messages").catch(() => []);
  const msgRows = msgs.map(({ parentId, id, data }) => ({
    id,
    chat_id:   parentId,
    sender_id: resolveUid(uidMap, safeStr(data.senderId ?? data.sender_id)),
    text:      safeStr(data.text ?? data.content),
    type:      safeStr(data.type) ?? "text",
    media_url: safeStr(data.mediaUrl),
    read_by:   ((data.readBy ?? []) as string[]).map((u) => resolveUid(uidMap, u) ?? u),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("chat_messages", msgRows); addStat("chat_messages", r.inserted); }
  log(`  ✓ chats: ${chatRows.length}, messages: ${msgRows.length}`);

  const tickets = await getAllDocs("support_tickets").catch(() => []);
  const ticketRows = tickets.map(({ id, data }) => ({
    id,
    user_id:     resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    subject:     safeStr(data.subject),
    description: safeStr(data.description),
    category:    safeStr(data.category),
    status:      safeStr(data.status) ?? "open",
    assigned_to: resolveUid(uidMap, safeStr(data.assignedTo)),
    created_at:  toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at:  toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("support_tickets", ticketRows); }
  const replies = await getAllSubDocs("support_tickets", "replies").catch(() => []);
  const replyRows = replies.map(({ parentId, id, data }) => ({
    id,
    ticket_id:  parentId,
    author_id:  resolveUid(uidMap, safeStr(data.authorId ?? data.author_id)),
    content:    safeStr(data.content),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("ticket_replies", replyRows); }
  log(`  ✓ support_tickets: ${ticketRows.length}, replies: ${replyRows.length}`);

  const promos = await getAllDocs("promo_codes").catch(() => []);
  const promoRows = promos.map(({ id, data }) => ({
    id,
    code:         safeStr(data.code) ?? id,
    creator_id:   resolveUid(uidMap, safeStr(data.creatorId)),
    discount_pct: safeNum(data.discountPct),
    discount_xaf: safeNum(data.discountXaf),
    max_uses:     safeNum(data.maxUses),
    used_count:   safeNum(data.usedCount) ?? 0,
    expires_at:   toTimestamp(data.expiresAt),
    is_active:    safeBool(data.isActive ?? true),
    created_at:   toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("promo_codes", promoRows); }

  const notifs = await getAllDocs("broadcast_notifications").catch(() => []);
  const notifRows = notifs.map(({ id, data }) => ({
    id,
    user_id:      resolveUid(uidMap, safeStr(data.userId)),
    title:        safeStr(data.title) ?? "",
    body:         safeStr(data.body),
    channel:      "broadcast",
    data:         data.data ?? null,
    is_broadcast: true,
    created_at:   toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("notifications", notifRows); }
  log(`  ✓ promo_codes: ${promoRows.length}, notifications: ${notifRows.length}`);

  const content = [
    { fb: "blog_posts",   pg: "blog_posts",   t: (d: Record<string, unknown>) => ({ title: d.title, slug: d.slug, content: d.content, image_url: d.imageUrl, published: d.published ?? false, published_at: toTimestamp(d.publishedAt), author_id: resolveUid(uidMap, safeStr(d.authorId)) }) },
    { fb: "faqs",         pg: "faqs",         t: (d: Record<string, unknown>) => ({ question: d.question, answer: d.answer, category: d.category, sort_order: d.sortOrder }) },
    { fb: "travel_deals", pg: "travel_deals", t: (d: Record<string, unknown>) => ({ title: d.title, description: d.description, discount_pct: d.discountPct, expires_at: toTimestamp(d.expiresAt), is_active: d.isActive ?? true }) },
    { fb: "testimonials", pg: "testimonials", t: (d: Record<string, unknown>) => ({ user_id: resolveUid(uidMap, safeStr(d.userId)), content: d.content, rating: d.rating, approved: d.approved ?? false }) },
    { fb: "reviews",      pg: "reviews",      t: (d: Record<string, unknown>) => ({ user_id: resolveUid(uidMap, safeStr(d.userId)), entity_type: d.entityType, entity_id: d.entityId, rating: d.rating, content: d.content, approved: d.approved ?? false }) },
    { fb: "destinations", pg: "destinations", t: (d: Record<string, unknown>) => ({ name: d.name, description: d.description, image_url: d.imageUrl, is_active: d.isActive ?? true }) },
    { fb: "partners",     pg: "partners",     t: (d: Record<string, unknown>) => ({ name: d.name, logo_url: d.logoUrl, website: d.website }) },
  ];
  for (const { fb, pg, t } of content) {
    const docs = await getAllDocs(fb).catch(() => []);
    const rows = docs.map(({ id, data }) => ({ id, ...t(data) }));
    if (!DRY_RUN) { await upsertBatch(pg, rows); }
    log(`  ✓ ${fb}: ${rows.length}`);
  }

  markComplete("7");
}

// ════════════════════════════════════════════════════════════
// PHASE 8 — AI + WHATSAPP
// ════════════════════════════════════════════════════════════
async function phase8(uidMap: UidMap) {
  phaseHeader(8, "AI + WhatsApp");

  const simple = [
    { fb: "jarvis_users",       pg: "jarvis_users",       t: (id: string, d: Record<string, unknown>) => ({ id, phone: d.phone ?? id, name: d.name, state: d.state ?? null, created_at: toTimestamp(d.createdAt) ?? new Date().toISOString(), updated_at: toTimestamp(d.updatedAt) ?? new Date().toISOString() }) },
    { fb: "jarvis_logs",        pg: "jarvis_logs",        t: (id: string, d: Record<string, unknown>) => ({ id, event_type: safeStr(d.eventType ?? d.event_type) ?? "webhook", phone: d.phone, payload: d.payload ?? d.data ?? null, level: d.level ?? "info", created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "whatsapp_bookings",  pg: "whatsapp_bookings",  t: (id: string, d: Record<string, unknown>) => ({ id, phone: d.phone ?? "", type: d.type, data: d.data ?? null, status: d.status ?? "pending", created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "ai_templates",       pg: "ai_templates",       t: (id: string, d: Record<string, unknown>) => ({ id, name: d.name, prompt: d.prompt, is_active: d.isActive ?? true }) },
    { fb: "whatsapp_messages",  pg: "whatsapp_messages",  t: (id: string, d: Record<string, unknown>) => ({ id, wa_id: d.waId, phone: d.phone, direction: d.direction, type: d.type, content: d.content ?? null, status: d.status ?? "sent", created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "whatsapp_templates", pg: "whatsapp_templates", t: (id: string, d: Record<string, unknown>) => ({ id, name: safeStr(d.name) ?? id, language: d.language ?? "en", components: d.components ?? null, is_active: d.isActive ?? true }) },
    { fb: "whatsapp_contacts",  pg: "whatsapp_contacts",  t: (id: string, d: Record<string, unknown>) => ({ id, phone: safeStr(d.phone) ?? id, name: d.name, opted_in: d.optedIn ?? false }) },
    { fb: "wa_dead_letter",     pg: "wa_dead_letter",     t: (id: string, d: Record<string, unknown>) => ({ id, payload: d.payload ?? null, error: d.error, retries: d.retries ?? 0 }) },
  ];
  for (const { fb, pg, t } of simple) {
    const docs = await getAllDocs(fb).catch(() => []);
    const rows = docs.map(({ id, data }) => t(id, data));
    if (!DRY_RUN) { const r = await upsertBatch(pg, rows); addStat(pg, r.inserted); }
    log(`  ✓ ${fb}: ${rows.length}`);
  }

  const jcl = await getAllSubDocs("jarvis_users", "chat_logs").catch(() => []);
  const jclRows = jcl.map(({ parentId, id, data }) => ({
    id,
    phone:      parentId,
    direction:  safeStr(data.direction) ?? "inbound",
    message:    safeStr(data.message),
    intent:     safeStr(data.intent),
    data:       data.data ?? null,
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("jarvis_chat_logs", jclRows); }
  log(`  ✓ jarvis_chat_logs: ${jclRows.length}`);

  const threads = await getAllDocs("elyft_threads").catch(() => []);
  const threadRows = threads.map(({ id, data }) => ({
    id,
    user_id:    resolveUid(uidMap, safeStr(data.userId)) ?? safeStr(data.userId),
    title:      safeStr(data.title),
    model:      safeStr(data.model),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("elyft_threads", threadRows); }

  const eMsgs = await getAllSubDocs("elyft_threads", "messages").catch(() => []);
  const eMsgRows = eMsgs.map(({ parentId, id, data }) => ({
    id,
    thread_id:  parentId,
    user_id:    resolveUid(uidMap, safeStr(data.userId)) ?? safeStr(data.userId),
    role:       safeStr(data.role) ?? "user",
    content:    safeStr(data.content),
    tokens:     safeNum(data.tokens),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("elyft_messages", eMsgRows); }
  log(`  ✓ elyft_threads: ${threadRows.length}, elyft_messages: ${eMsgRows.length}`);

  markComplete("8");
}

// ════════════════════════════════════════════════════════════
// PHASE 9 — CREATORS HUB
// ════════════════════════════════════════════════════════════
async function phase9(uidMap: UidMap) {
  phaseHeader(9, "Creators hub");

  const statsD = await getAllDocs("creator_stats").catch(() => []);
  const statsRows = statsD.map(({ id, data }) => ({
    user_id:      resolveUid(uidMap, id) ?? id,
    clicks:       safeNum(data.clicks) ?? 0,
    conversions:  safeNum(data.conversions) ?? 0,
    earnings_xaf: safeNum(data.earningsXaf) ?? 0,
    updated_at:   toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_stats", statsRows, "user_id"); }

  const milestones = await getAllDocs("creator_milestones").catch(() => []);
  const milestoneRows = milestones.map(({ id, data }) => ({
    id,
    name:         safeStr(data.name),
    description:  safeStr(data.description),
    target_value: safeNum(data.targetValue),
    reward_xaf:   safeNum(data.rewardXaf),
    badge_url:    safeStr(data.badgeUrl),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_milestones", milestoneRows); }

  const catalog = await getAllDocs("creator_reward_catalog").catch(() => []);
  const catalogRows = catalog.map(({ id, data }) => ({
    id,
    name:        safeStr(data.name),
    description: safeStr(data.description),
    cost_points: safeNum(data.costPoints),
    is_active:   safeBool(data.isActive ?? true),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_reward_catalog", catalogRows); }

  const payoutsD = await getAllDocs("creator_payouts").catch(() => []);
  const payoutRows = payoutsD.map(({ id, data }) => ({
    id,
    user_id:    resolveUid(uidMap, safeStr(data.userId ?? id)),
    amount_xaf: safeNum(data.amountXaf ?? data.amount) ?? 0,
    status:     safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_payouts", payoutRows); }

  const refs = await getAllDocs("creator_referrals").catch(() => []);
  const refRows = refs.map(({ id, data }) => ({
    id,
    referrer_id: resolveUid(uidMap, safeStr(data.referrerId ?? data.referrer_id)),
    referred_id: resolveUid(uidMap, safeStr(data.referredId)),
    code:        safeStr(data.code),
    status:      safeStr(data.status) ?? "pending",
    bonus_xaf:   safeNum(data.bonusXaf),
    created_at:  toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_referrals", refRows); }

  log(`  ✓ creator_stats: ${statsRows.length}, milestones: ${milestoneRows.length}, payouts: ${payoutRows.length}, referrals: ${refRows.length}`);
  markComplete("9");
}

// ════════════════════════════════════════════════════════════
// PHASE 10 — SETTINGS + AUDIT
// ════════════════════════════════════════════════════════════
async function phase10(uidMap: UidMap) {
  phaseHeader(10, "Settings + audit logs");

  try {
    const db = (await import("./firebase-export")).getNamedFirestore();
    const settingsDoc = await db.doc("system/settings").get();
    if (settingsDoc.exists) {
      for (const [key, value] of Object.entries(settingsDoc.data() ?? {})) {
        if (!DRY_RUN) {
          await getSupabase()
            .from("app_settings")
            .upsert([{ key, value: JSON.stringify(value), description: "Migrated from Firestore" }], { onConflict: "key", ignoreDuplicates: true });
        }
      }
      log(`  ✓ app_settings from /system/settings: ${Object.keys(settingsDoc.data() ?? {}).length} keys`);
    }
  } catch (err) { log(`  ⚠ Could not read /system/settings: ${err}`); }

  const auditDocs = await getAllDocs("audit_logs").catch(() => []);
  const auditRows = auditDocs.map(({ id, data }) => ({
    id,
    actor_id:    resolveUid(uidMap, safeStr(data.actorId ?? data.actor_id)),
    action:      safeStr(data.action) ?? "",
    entity_type: safeStr(data.entityType),
    metadata:    data.metadata ?? null,
    created_at:  toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("audit_logs", auditRows); addStat("audit_logs", r.inserted); }
  log(`  ✓ audit_logs: ${auditRows.length}`);

  const roleDocs = await getAllDocs("roles").catch(() => []);
  const roleRows = roleDocs.map(({ id, data }) => ({
    id,
    name:        safeStr(data.name) ?? id,
    permissions: data.permissions ?? [],
    is_system:   safeBool(data.isSystem),
    created_at:  toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("system_roles", roleRows); }
  log(`  ✓ system_roles: ${roleRows.length}`);

  markComplete("10");
}

// ════════════════════════════════════════════════════════════
// PHASE 11 — STORAGE (SKIPPED)
// Firebase Storage is not used in this migration build.
// Migrate files separately using one of:
//   • rclone copy gs://<firebase-bucket> supabase:<bucket>
//   • gsutil -m cp -r gs://<firebase-bucket>/* /tmp && supabase storage cp ...
//   • Supabase dashboard manual upload
// ════════════════════════════════════════════════════════════
async function phase11() {
  phaseHeader(11, "Storage — SKIPPED");
  log("  ⚠  Firebase Storage migration is disabled in this build.");
  log("     Transfer files manually using rclone or gsutil.");
  log("     Example: rclone copy gs://<your-firebase-bucket> :s3,provider=Supabase:<bucket>");
  markComplete("11");
}

// ════════════════════════════════════════════════════════════
// PHASE 12 — VALIDATION + WELCOME EMAILS
// ════════════════════════════════════════════════════════════
async function phase12(uidMap: UidMap) {
  phaseHeader(12, "Validation + report");
  const report = await runValidation(uidMap, log);
  if (!DRY_RUN) saveMigrationReport(report, { dry_run: false, stats, total_errors: errors.length, uid_map_size: Object.keys(uidMap).length });

  if (SEND_EMAILS && !DRY_RUN) {
    log("\n── Sending welcome/reset emails…");
    const { data: profiles } = await getSupabase()
      .from("profiles")
      .select("id, email")
      .not("firebase_uid", "is", null);
    let sent = 0;
    for (const p of profiles ?? []) {
      if (!p.email) continue;
      const link = await generateRecoveryLink(p.email).catch(() => null);
      if (link) { log(`  ✓ Link generated for ${p.email}`); sent++; }
    }
    log(`  ✓ Recovery links generated: ${sent}`);
  }

  if (report.failed.length === 0) log("\n  ✅ All validation checks passed!");
  else log(`\n  ⚠️  ${report.failed.length} check(s) failed. See MIGRATION_REPORT.json`);

  markComplete("12");
}

// ════════════════════════════════════════════════════════════
// MAIN
// ════════════════════════════════════════════════════════════
async function main() {
  console.log("\n╔══════════════════════════════════════════════════════════╗");
  console.log("║   EataLyft — Firebase → Supabase Migration Engine        ║");
  console.log(`║   Mode: ${DRY_RUN ? "DRY RUN (no writes)              " : "LIVE EXECUTION                    "} ║`);
  console.log("║   Storage: DISABLED (migrate files separately)           ║");
  console.log("╚══════════════════════════════════════════════════════════╝");

  loadProgress();

  try {
    const should = (p: number) => SINGLE_PHASE === null || SINGLE_PHASE === p;

    if (should(0)  && !isComplete("0"))  await phase0();

    if (!DRY_RUN && !isComplete("seed")) {
      phaseHeader("seed", "Superadmin seed");
      await seedSuperAdmin();
      markComplete("seed");
    }

    let uidMap: UidMap = loadUidMap();

    if (should(1)  && !isComplete("1"))  uidMap = await phase1();
    else if (should(1)) { uidMap = loadUidMap(); log("\nPhase 1 already complete — uid_map loaded from disk."); }

    if (should(2)  && !isComplete("2"))  await phase2(uidMap);
    if (should(3)  && !isComplete("3"))  await phase3(uidMap);
    if (should(4)  && !isComplete("4"))  await phase4(uidMap);
    if (should(5)  && !isComplete("5"))  await phase5(uidMap);
    if (should(6)  && !isComplete("6"))  await phase6(uidMap);
    if (should(7)  && !isComplete("7"))  await phase7(uidMap);
    if (should(8)  && !isComplete("8"))  await phase8(uidMap);
    if (should(9)  && !isComplete("9"))  await phase9(uidMap);
    if (should(10) && !isComplete("10")) await phase10(uidMap);
    if (should(11) && !isComplete("11")) await phase11();
    if (should(12) && !isComplete("12")) await phase12(uidMap);

    console.log(`\n${"═".repeat(45)}\n  Migration complete! Errors: ${errors.length}\n${"═".repeat(45)}\n`);
  } catch (err) {
    console.error("\n✗ Fatal:", err);
    saveProgress();
    process.exitCode = 1;
  }
}

main();