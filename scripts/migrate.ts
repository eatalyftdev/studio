/**
 * migrate.ts — EataLyft Firebase → Replit PostgreSQL migration engine.
 *
 * Usage:
 *   npx ts-node scripts/migrate.ts --dry-run        # preview only
 *   npx ts-node scripts/migrate.ts                  # execute
 *   npx ts-node scripts/migrate.ts --send-emails    # execute + send welcome emails
 *   npx ts-node scripts/migrate.ts --phase 5        # run a single phase
 *
 * Checkpoint: progress saved to scripts/migration_progress.json
 * UID map:    saved to scripts/uid_map.json
 * Errors:     logged to scripts/migration_errors.json
 * Report:     written to MIGRATION_REPORT.json after Phase 12
 */

import { config } from "dotenv";
config();

import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import {
  getFirestore,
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
  getPool,
  closePool,
  upsertBatch,
  upsertOne,
  newId,
  profileExistsByFirebaseUid,
  checkTablesExist,
  seedSuperAdmin,
} from "./supabase-import";
import {
  loadUidMap,
  saveUidMap,
  resolveUid,
  UidMap,
} from "./uid-map";
import { transferAllFiles } from "./storage-transfer";
import { runValidation, saveMigrationReport } from "./validator";

// ── CLI flags ───────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const SEND_EMAILS = args.includes("--send-emails");
const SINGLE_PHASE = (() => {
  const idx = args.indexOf("--phase");
  if (idx >= 0 && args[idx + 1]) return parseInt(args[idx + 1]!);
  return null;
})();

// ── State files ──────────────────────────────────────────────────────────────

const PROGRESS_FILE = "scripts/migration_progress.json";
const ERRORS_FILE = "scripts/migration_errors.json";

let progress: Record<string, boolean> = {};
let errors: Array<{ phase: string; id: string; error: string }> = [];

function loadProgress() {
  if (fs.existsSync(PROGRESS_FILE))
    progress = JSON.parse(fs.readFileSync(PROGRESS_FILE, "utf8"));
  if (fs.existsSync(ERRORS_FILE))
    errors = JSON.parse(fs.readFileSync(ERRORS_FILE, "utf8"));
}

function saveProgress() {
  if (!DRY_RUN) {
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
    fs.writeFileSync(ERRORS_FILE, JSON.stringify(errors, null, 2));
  }
}

function isPhaseComplete(phase: string): boolean {
  return progress[phase] === true;
}

function markPhaseComplete(phase: string) {
  progress[phase] = true;
  saveProgress();
}

function logError(phase: string, id: string, err: unknown) {
  const entry = { phase, id, error: String(err) };
  errors.push(entry);
  console.error(`    ✗ [${phase}] ${id}: ${err}`);
  saveProgress();
}

// ── Stats ────────────────────────────────────────────────────────────────────

const stats: Record<string, number> = {};

function addStat(key: string, n: number) {
  stats[key] = (stats[key] ?? 0) + n;
}

// ── Retry wrapper ─────────────────────────────────────────────────────────────

async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  delay = 500
): Promise<T> {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, delay * Math.pow(2, i)));
    }
  }
  throw new Error("retry exhausted");
}

// ── Log helper ───────────────────────────────────────────────────────────────

function log(msg: string) {
  console.log(msg);
}

function phaseHeader(n: number, title: string) {
  log(`\n${"─".repeat(60)}`);
  log(`Phase ${n} — ${title}${DRY_RUN ? " [DRY RUN]" : ""}`);
  log("─".repeat(60));
}

// ════════════════════════════════════════════════════════════════
// PHASE 0 — PREFLIGHT
// ════════════════════════════════════════════════════════════════

async function phase0() {
  phaseHeader(0, "Preflight checks");

  const required = [
    "DATABASE_URL",
    "FB_PROJECT_ID",
    "FB_CLIENT_EMAIL",
    "FB_PRIVATE_KEY",
  ];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing env vars: ${missing.join(", ")}`);
  log("  ✓ Environment variables present");

  const { missing: missingTables } = await checkTablesExist();
  if (missingTables.length) throw new Error(`Missing DB tables: ${missingTables.join(", ")}`);
  log("  ✓ All required PostgreSQL tables exist");

  const db = getFirestore();
  await db.collection("users").limit(1).get();
  log("  ✓ Firestore connection OK");

  const pool = getPool();
  await pool.query("SELECT 1");
  log("  ✓ PostgreSQL connection OK");

  const collections = [
    "users", "drivers", "agents", "handymen", "nannies", "hotels",
    "vendors", "agencies", "rides", "parcels", "bus", "food_orders",
    "wallets", "chats",
  ];
  log("\n  Firestore collection counts:");
  for (const col of collections) {
    try {
      const n = await countCollection(col);
      log(`    ${col}: ${n}`);
      stats[`firestore_${col}`] = n;
    } catch {
      log(`    ${col}: (error reading)`);
    }
  }

  const fbUsers = await listAllAuthUsers();
  log(`\n  Firebase Auth users: ${fbUsers.length}`);
  stats.firebase_auth_users = fbUsers.length;

  markPhaseComplete("0");
}

// ════════════════════════════════════════════════════════════════
// PHASE 1 — AUTH USERS → uid_map
// ════════════════════════════════════════════════════════════════

async function phase1(): Promise<UidMap> {
  phaseHeader(1, "Auth users → uid_map");

  const uidMap = loadUidMap();
  const users = await listAllAuthUsers();
  log(`  Firebase Auth users: ${users.length}`);
  let created = 0, skipped = 0;

  for (const user of users) {
    if (uidMap[user.uid]) { skipped++; continue; }

    const existingId = await profileExistsByFirebaseUid(user.uid);
    if (existingId) {
      uidMap[user.uid] = existingId;
      skipped++;
      continue;
    }

    const newUid = newId();
    uidMap[user.uid] = newUid;

    if (!DRY_RUN) {
      try {
        await withRetry(() =>
          upsertOne("profiles", {
            id: newUid,
            email: user.email ?? null,
            phone: user.phoneNumber ?? null,
            display_name: user.displayName ?? null,
            photo_url: user.photoURL ?? null,
            firebase_uid: user.uid,
            role: (user.customClaims?.role as string) ?? "customer",
            status: user.disabled ? "suspended" : "active",
            created_at: user.metadata.creationTime
              ? new Date(user.metadata.creationTime).toISOString()
              : new Date().toISOString(),
          })
        );

        await withRetry(() =>
          upsertOne("wallets", {
            id: newId(),
            user_id: newUid,
            balance: 0,
            points: 0,
            currency: "XAF",
            status: "active",
          })
        );

        created++;
      } catch (err) {
        logError("phase1", user.uid, err);
        delete uidMap[user.uid];
      }
    } else {
      log(`  [DRY] ${user.email ?? user.uid} → ${newUid}`);
      created++;
    }

    if ((created + skipped) % 100 === 0) {
      saveUidMap(uidMap);
      log(`  … ${created + skipped} / ${users.length}`);
    }
  }

  saveUidMap(uidMap);
  log(`  ✓ Created: ${created}, Skipped: ${skipped}`);
  addStat("profiles_created", created);
  markPhaseComplete("1");
  return uidMap;
}

// ════════════════════════════════════════════════════════════════
// PHASE 2 — PROFILES + ROLE EXTENSION TABLES
// ════════════════════════════════════════════════════════════════

async function phase2(uidMap: UidMap) {
  phaseHeader(2, "Profiles + role extension tables");

  // /users
  const users = await getAllDocs("users");
  for (const { id: fbUid, data } of users) {
    const pgId = resolveUid(uidMap, fbUid) ?? resolveUid(uidMap, safeStr(data.uid) ?? "");
    if (!pgId) { logError("phase2/users", fbUid, "uid not in map"); continue; }
    if (!DRY_RUN) {
      try {
        await withRetry(() =>
          getPool().query(
            `UPDATE public.profiles SET
               display_name = COALESCE($2, display_name),
               phone        = COALESCE($3, phone),
               custom_uid   = COALESCE($4, custom_uid),
               photo_url    = COALESCE($5, photo_url)
             WHERE id = $1`,
            [
              pgId,
              safeStr(data.displayName ?? data.name),
              safeStr(data.phone ?? data.phoneNumber),
              safeStr(data.customUid ?? data.uid_custom),
              safeStr(data.photoURL ?? data.photo_url),
            ]
          )
        );
      } catch (err) { logError("phase2/users", fbUid, err); }
    }
  }
  log(`  ✓ /users patched (${users.length})`);

  // Role extension tables
  const roleMap: Array<{
    collection: string;
    table: string;
    role: string;
    extra?: (data: Record<string, unknown>) => Record<string, unknown>;
  }> = [
    {
      collection: "drivers",
      table: "driver_profiles",
      role: "driver",
      extra: (d) => ({
        vehicle_type: safeStr(d.vehicleType),
        vehicle_plate: safeStr(d.plate ?? d.vehiclePlate),
        is_available: safeBool(d.isAvailable),
        rating: safeNum(d.rating),
        total_rides: safeNum(d.totalRides),
        is_verified: safeBool(d.isVerified),
      }),
    },
    {
      collection: "agents",
      table: "agent_profiles",
      role: "agent",
      extra: (d) => ({
        agency_name: safeStr(d.agencyName),
        station: safeStr(d.station),
        is_available: safeBool(d.isAvailable),
        rating: safeNum(d.rating),
      }),
    },
    {
      collection: "handymen",
      table: "handyman_profiles",
      role: "handyman",
      extra: (d) => ({
        services: d.services ?? [],
        experience_yrs: safeNum(d.experienceYrs),
        rate_per_hour: safeNum(d.ratePerHour),
        is_available: safeBool(d.isAvailable),
        rating: safeNum(d.rating),
      }),
    },
    {
      collection: "nannies",
      table: "nanny_profiles",
      role: "nanny",
      extra: (d) => ({
        services: d.services ?? [],
        experience_yrs: safeNum(d.experienceYrs),
        rate_per_hour: safeNum(d.ratePerHour),
        is_available: safeBool(d.isAvailable),
        rating: safeNum(d.rating),
      }),
    },
  ];

  for (const { collection, table, role, extra } of roleMap) {
    const docs = await getAllDocs(collection);
    let done = 0;
    for (const { id: fbUid, data } of docs) {
      const pgId = resolveUid(uidMap, fbUid) ?? resolveUid(uidMap, safeStr(data.auth_uid) ?? "");
      if (!pgId) { logError(`phase2/${collection}`, fbUid, "uid not in map"); continue; }
      if (!DRY_RUN) {
        try {
          await getPool().query(
            `UPDATE public.profiles SET role = $2 WHERE id = $1 AND role = 'customer'`,
            [pgId, role]
          );
          await upsertOne(table, { id: pgId, ...(extra ? extra(data) : {}) });
          done++;
        } catch (err) { logError(`phase2/${collection}`, fbUid, err); }
      } else done++;
    }
    log(`  ✓ ${collection} → ${table}: ${done}`);
    addStat(`phase2_${collection}`, done);
  }

  markPhaseComplete("2");
}

// ════════════════════════════════════════════════════════════════
// PHASE 3 — OPERATIONAL ROLES
// ════════════════════════════════════════════════════════════════

async function phase3(uidMap: UidMap) {
  phaseHeader(3, "Operational roles");

  const ops = [
    { col: "admins",       table: "admin_profiles",      role: "admin",       extra: (d: Record<string, unknown>) => ({ permissions: d.permissions ?? [], is_super: safeBool(d.isSuper) }) },
    { col: "accountants",  table: "accountant_profiles", role: "accountant",  extra: () => ({}) },
    { col: "dispatchers",  table: "dispatcher_profiles", role: "dispatch",    extra: () => ({}) },
    {
      col: "sub_agents", table: "sub_agent_profiles", role: "sub_agent",
      extra: (d: Record<string, unknown>) => ({
        agency_id: resolveUid(uidMap, safeStr(d.agencyId)) ?? safeStr(d.agencyId),
        station_id: safeStr(d.stationId),
        is_active: safeBool(d.isActive ?? true),
      }),
    },
    {
      col: "influencers", table: "influencer_profiles", role: "influencer",
      extra: (d: Record<string, unknown>) => ({
        referral_code: safeStr(d.referralCode),
        total_referrals: safeNum(d.totalReferrals) ?? 0,
        tier: safeStr(d.tier) ?? "bronze",
      }),
    },
  ];

  for (const { col, table, role, extra } of ops) {
    const docs = await getAllDocs(col).catch(() => [] as Awaited<ReturnType<typeof getAllDocs>>);
    let done = 0;
    for (const { id: fbUid, data } of docs) {
      const pgId = resolveUid(uidMap, fbUid) ?? resolveUid(uidMap, safeStr(data.auth_uid) ?? "");
      if (!pgId) { logError(`phase3/${col}`, fbUid, "uid not in map"); continue; }
      if (!DRY_RUN) {
        try {
          await getPool().query(
            `UPDATE public.profiles SET role = $2 WHERE id = $1`,
            [pgId, role]
          );
          await upsertOne(table, { id: pgId, ...extra(data) });
          done++;
        } catch (err) { logError(`phase3/${col}`, fbUid, err); }
      } else done++;
    }
    log(`  ✓ ${col} → ${table}: ${done}`);
    addStat(`phase3_${col}`, done);
  }

  markPhaseComplete("3");
}

// ════════════════════════════════════════════════════════════════
// PHASE 4 — AGENCIES + FLEET
// ════════════════════════════════════════════════════════════════

async function phase4(uidMap: UidMap) {
  phaseHeader(4, "Agencies + fleet");

  const agencies = await getAllDocs("agencies").catch(() => []);
  let done = 0;
  for (const { id: fbId, data } of agencies) {
    const pgId = resolveUid(uidMap, fbId) ?? resolveUid(uidMap, safeStr(data.auth_uid) ?? "") ?? fbId;
    if (!DRY_RUN) {
      try {
        await upsertOne("agency_profiles", {
          id: pgId,
          agency_name: safeStr(data.name ?? data.agencyName),
          region: safeStr(data.region),
          custom_uid: safeStr(data.customUid),
          is_active: safeBool(data.isActive ?? true),
          created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
        });
        done++;
      } catch (err) { logError("phase4/agencies", fbId, err); }
    } else done++;
  }
  log(`  ✓ agencies: ${done}`);

  const stations = await getAllSubDocs("agencies", "stations").catch(() => []);
  const stDone: string[] = [];
  for (const { parentId, id, data } of stations) {
    const agencyPgId = resolveUid(uidMap, parentId) ?? parentId;
    if (!DRY_RUN) {
      try {
        await upsertOne("agency_stations", {
          id: id,
          agency_id: agencyPgId,
          name: safeStr(data.name),
          city: safeStr(data.city),
          address: safeStr(data.address),
          is_active: safeBool(data.isActive ?? true),
        });
        stDone.push(id);
      } catch (err) { logError("phase4/stations", id, err); }
    }
  }
  log(`  ✓ agency_stations: ${DRY_RUN ? stations.length : stDone.length}`);

  const invites = await getAllDocs("agencyInvites").catch(() => []);
  const invRows = invites.map(({ id, data }) => ({
    id,
    agency_id: resolveUid(uidMap, safeStr(data.agencyId)) ?? safeStr(data.agencyId),
    email: safeStr(data.email),
    role: safeStr(data.role) ?? "sub_agent",
    status: safeStr(data.status) ?? "pending",
    created_by: resolveUid(uidMap, safeStr(data.createdBy)),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) {
    const res = await upsertBatch("agency_invites", invRows);
    addStat("agency_invites", res.inserted);
    res.errors.forEach((e) => logError("phase4/invites", e.row.id as string, e.error));
  }
  log(`  ✓ agency_invites: ${invRows.length}`);

  markPhaseComplete("4");
}

// ════════════════════════════════════════════════════════════════
// PHASE 5 — FINANCIAL
// ════════════════════════════════════════════════════════════════

async function phase5(uidMap: UidMap) {
  phaseHeader(5, "Financial");

  // Wallets — update balances
  const wallets = await getAllDocs("wallets").catch(() => []);
  for (const { id: fbUid, data } of wallets) {
    const pgId = resolveUid(uidMap, fbUid);
    if (!pgId) continue;
    if (!DRY_RUN) {
      try {
        await getPool().query(
          `UPDATE public.wallets SET balance = $2 WHERE user_id = $1`,
          [pgId, safeNum(data.balance) ?? 0]
        );
      } catch (err) { logError("phase5/wallets", fbUid, err); }
    }
  }
  log(`  ✓ wallet balances patched: ${wallets.length}`);

  // wallet transactions (subcollections)
  const txSub = await getAllSubDocs("wallets", "transactions").catch(() => []);
  const txRows = txSub.map(({ parentId, id, data }) => ({
    id,
    wallet_id: resolveUid(uidMap, parentId) ?? parentId,
    user_id: resolveUid(uidMap, parentId) ?? parentId,
    type: safeStr(data.type) ?? "credit",
    amount: safeNum(data.amount) ?? 0,
    currency: safeStr(data.currency) ?? "XAF",
    description: safeStr(data.description),
    reference: safeStr(data.reference ?? data.ref),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));

  // top-level /transactions
  const txTop = await getAllDocs("transactions").catch(() => []);
  const txTopRows = txTop.map(({ id, data }) => ({
    id,
    wallet_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)) ?? safeStr(data.userId),
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    type: safeStr(data.type) ?? "credit",
    amount: safeNum(data.amount) ?? 0,
    currency: safeStr(data.currency) ?? "XAF",
    description: safeStr(data.description),
    reference: safeStr(data.reference),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));

  if (!DRY_RUN) {
    const r1 = await upsertBatch("wallet_transactions", txRows);
    const r2 = await upsertBatch("wallet_transactions", txTopRows);
    addStat("wallet_transactions", r1.inserted + r2.inserted);
  }
  log(`  ✓ wallet_transactions: ${txRows.length + txTopRows.length}`);

  // payout_requests
  const payouts = await getAllDocs("payout_requests").catch(() => []);
  const payoutRows = payouts.map(({ id, data }) => ({
    id,
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    amount: safeNum(data.amount) ?? 0,
    method: safeStr(data.method),
    status: safeStr(data.status) ?? "pending",
    note: safeStr(data.note),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("payout_requests", payoutRows); addStat("payout_requests", r.inserted); }
  log(`  ✓ payout_requests: ${payoutRows.length}`);

  markPhaseComplete("5");
}

// ════════════════════════════════════════════════════════════════
// PHASE 6 — VERTICALS
// ════════════════════════════════════════════════════════════════

async function phase6(uidMap: UidMap) {
  phaseHeader(6, "Verticals");

  // Rides
  const rides = await getAllDocs("rides").catch(() => []);
  const rideRows = rides.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid ?? data.uid),
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    driver_id: resolveUid(uidMap, safeStr(data.driverId ?? data.driver_id)),
    pickup_address: safeStr(data.pickupAddress),
    pickup_lat: safeNum(data.pickupLat),
    pickup_lng: safeNum(data.pickupLng),
    dropoff_address: safeStr(data.dropoffAddress),
    dropoff_lat: safeNum(data.dropoffLat),
    dropoff_lng: safeNum(data.dropoffLng),
    route_distance_meters: safeNum(data.routeDistanceMeters),
    route_duration_secs: safeNum(data.routeDurationSecs),
    route_polyline: safeStr(data.routePolyline),
    fare_xaf: safeNum(data.fareXaf ?? data.fare),
    status: safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("rides", rideRows); addStat("rides", r.inserted); }
  log(`  ✓ rides: ${rideRows.length}`);

  // Parcels
  const parcels = await getAllDocs("parcels").catch(() => []);
  const parcelRows = parcels.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid),
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    agent_id: resolveUid(uidMap, safeStr(data.agentId ?? data.agent_id)),
    pickup_address: safeStr(data.pickupAddress),
    dropoff_address: safeStr(data.dropoffAddress),
    route_distance_meters: safeNum(data.routeDistanceMeters),
    route_duration_secs: safeNum(data.routeDurationSecs),
    distance_fare_xaf: safeNum(data.distanceFareXaf),
    base_fare_xaf: safeNum(data.baseFareXaf),
    status: safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("parcels", parcelRows); addStat("parcels", r.inserted); }
  log(`  ✓ parcels: ${parcelRows.length}`);

  // Bus trips (/trips)
  const trips = await getAllDocs("trips").catch(() => []);
  const tripRows = trips.map(({ id, data }) => ({
    id,
    agency_id: resolveUid(uidMap, safeStr(data.agencyId)) ?? safeStr(data.agencyId),
    origin: safeStr(data.origin),
    destination: safeStr(data.destination),
    departure_at: toTimestamp(data.departureAt ?? data.departure),
    arrival_at: toTimestamp(data.arrivalAt ?? data.arrival),
    total_seats: safeNum(data.totalSeats),
    booked_seats: safeNum(data.bookedSeats) ?? 0,
    price_xaf: safeNum(data.priceXaf ?? data.price),
    status: safeStr(data.status) ?? "scheduled",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("bus_trips", tripRows); addStat("bus_trips", r.inserted); }
  log(`  ✓ bus_trips: ${tripRows.length}`);

  // Bus bookings (/bus)
  const busBookings = await getAllDocs("bus").catch(() => []);
  const busRows = busBookings.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid ?? data.ticketRef),
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    trip_id: safeStr(data.tripId ?? data.trip_id) ?? "",
    agency_id: resolveUid(uidMap, safeStr(data.agencyId)) ?? safeStr(data.agencyId) ?? "",
    seat_count: safeNum(data.seatCount) ?? 1,
    total_xaf: safeNum(data.totalXaf ?? data.total),
    status: safeStr(data.status) ?? "pending",
    checked_in: safeBool(data.checkedIn),
    qr_code: safeStr(data.qrCode),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("bus_bookings", busRows); addStat("bus_bookings", r.inserted); }
  log(`  ✓ bus_bookings: ${busRows.length}`);

  // Food orders
  const foodOrders = await getAllDocs("food_orders").catch(() => []);
  const foodRows = foodOrders.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid),
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    vendor_id: resolveUid(uidMap, safeStr(data.vendorId ?? data.vendor_id)) ?? safeStr(data.vendorId),
    agent_id: resolveUid(uidMap, safeStr(data.agentId)),
    items: data.items ?? [],
    total_xaf: safeNum(data.totalXaf ?? data.total) ?? 0,
    status: safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("food_orders", foodRows); addStat("food_orders", r.inserted); }
  log(`  ✓ food_orders: ${foodRows.length}`);

  // Vendors + menu
  const vendors = await getAllDocs("vendors").catch(() => []);
  for (const { id: fbId, data } of vendors) {
    const pgId = resolveUid(uidMap, fbId) ?? fbId;
    if (!DRY_RUN) {
      try {
        await upsertOne("vendors", {
          id: pgId,
          name: safeStr(data.name),
          type: safeStr(data.type),
          address: safeStr(data.address),
          city: safeStr(data.city),
          is_open: safeBool(data.isOpen ?? true),
          cover_url: safeStr(data.coverUrl),
          rating: safeNum(data.rating),
          created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
        });
      } catch (err) { logError("phase6/vendors", fbId, err); }
    }
  }
  const menuItems = await getAllDocs("menu").catch(() => []);
  const menuRows = menuItems.map(({ id, data }) => ({
    id,
    vendor_id: resolveUid(uidMap, safeStr(data.vendorId)) ?? safeStr(data.vendorId),
    name: safeStr(data.name) ?? "",
    description: safeStr(data.description),
    price_xaf: safeNum(data.priceXaf ?? data.price),
    category: safeStr(data.category),
    image_url: safeStr(data.imageUrl),
    is_available: safeBool(data.isAvailable ?? true),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("menu_items", menuRows); }
  log(`  ✓ vendors: ${vendors.length}, menu_items: ${menuRows.length}`);

  // Hotels + rooms + bookings
  const hotels = await getAllDocs("hotels").catch(() => []);
  for (const { id: fbId, data } of hotels) {
    const pgId = resolveUid(uidMap, fbId) ?? fbId;
    if (!DRY_RUN) {
      try {
        await upsertOne("hotels", {
          id: pgId,
          name: safeStr(data.name),
          address: safeStr(data.address),
          city: safeStr(data.city),
          star_rating: safeNum(data.starRating),
          cover_url: safeStr(data.coverUrl),
          is_active: safeBool(data.isActive ?? true),
          created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
        });
      } catch (err) { logError("phase6/hotels", fbId, err); }
    }
  }
  const rooms = await getAllDocs("rooms").catch(() => []);
  const roomRows = rooms.map(({ id, data }) => ({
    id,
    hotel_id: resolveUid(uidMap, safeStr(data.hotelId)) ?? safeStr(data.hotelId),
    name: safeStr(data.name),
    type: safeStr(data.type),
    price_xaf: safeNum(data.priceXaf ?? data.price) ?? 0,
    capacity: safeNum(data.capacity),
    is_available: safeBool(data.isAvailable ?? true),
    images: data.images ?? [],
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("hotel_rooms", roomRows); }

  const hotelBks = await getAllDocs("hotel_bookings").catch(() => []);
  const hotelBkRows = hotelBks.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid),
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    hotel_id: resolveUid(uidMap, safeStr(data.hotelId)) ?? safeStr(data.hotelId),
    room_id: safeStr(data.roomId),
    check_in: safeStr(data.checkIn),
    check_out: safeStr(data.checkOut),
    total_amount: safeNum(data.totalAmount ?? data.total),
    status: safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("hotel_bookings", hotelBkRows); }
  log(`  ✓ hotels: ${hotels.length}, rooms: ${roomRows.length}, hotel_bookings: ${hotelBkRows.length}`);

  // Service jobs
  const handymanJobs = await getAllDocs("handyman_jobs").catch(() => []);
  const nannyJobs = await getAllDocs("nanny_jobs").catch(() => []);
  const jobRows = [
    ...handymanJobs.map(({ id, data }) => ({ id, service_type: "handyman", ...data })),
    ...nannyJobs.map(({ id, data }) => ({ id, service_type: "nanny", ...data })),
  ].map(({ id, service_type, ...data }) => ({
    id: String(id),
    service_type: String(service_type),
    custom_uid: safeStr((data as Record<string, unknown>).customUid),
    user_id: resolveUid(uidMap, safeStr((data as Record<string, unknown>).userId ?? (data as Record<string, unknown>).user_id)),
    provider_id: resolveUid(uidMap, safeStr((data as Record<string, unknown>).providerId ?? (data as Record<string, unknown>).handymanId ?? (data as Record<string, unknown>).nannyId)),
    description: safeStr((data as Record<string, unknown>).description),
    address: safeStr((data as Record<string, unknown>).address),
    scheduled_at: toTimestamp((data as Record<string, unknown>).scheduledAt),
    status: safeStr((data as Record<string, unknown>).status) ?? "open",
    price_xaf: safeNum((data as Record<string, unknown>).priceXaf ?? (data as Record<string, unknown>).price),
    created_at: toTimestamp((data as Record<string, unknown>).createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp((data as Record<string, unknown>).updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("service_jobs", jobRows); addStat("service_jobs", r.inserted); }
  log(`  ✓ service_jobs: ${jobRows.length}`);

  // Generic orders + deliveries
  const orders = await getAllDocs("orders").catch(() => []);
  const orderRows = orders.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid ?? data.uid),
    customer_uid: safeStr(data.customerUid ?? data.customer_uid),
    driver_uid: safeStr(data.driverUid ?? data.driver_uid),
    items: data.items,
    total_xaf: safeNum(data.totalXaf ?? data.total),
    status: safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("orders", orderRows); }

  const deliveries = await getAllDocs("deliveries").catch(() => []);
  const deliveryRows = deliveries.map(({ id, data }) => ({
    id,
    custom_uid: safeStr(data.customUid ?? data.uid),
    customer_uid: safeStr(data.customerUid ?? data.customer_uid),
    driver_uid: safeStr(data.driverUid ?? data.driver_uid),
    origin: safeStr(data.origin),
    destination: safeStr(data.destination),
    status: safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("deliveries", deliveryRows); }
  log(`  ✓ orders: ${orderRows.length}, deliveries: ${deliveryRows.length}`);

  markPhaseComplete("6");
}

// ════════════════════════════════════════════════════════════════
// PHASE 7 — COMMS & CONTENT
// ════════════════════════════════════════════════════════════════

async function phase7(uidMap: UidMap) {
  phaseHeader(7, "Comms & content");

  // Chats
  const chats = await getAllDocs("chats").catch(() => []);
  const chatRows = chats.map(({ id, data }) => ({
    id,
    participants: ((data.participants ?? []) as string[]).map(
      (uid) => resolveUid(uidMap, uid) ?? uid
    ),
    entity_type: safeStr(data.entityType ?? data.entity_type),
    entity_id: safeStr(data.entityId ?? data.entity_id),
    last_message: safeStr(data.lastMessage),
    last_msg_at: toTimestamp(data.lastMsgAt ?? data.lastMessageAt),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("chats", chatRows); addStat("chats", r.inserted); }
  log(`  ✓ chats: ${chatRows.length}`);

  // Chat messages (subcollection)
  const msgs = await getAllSubDocs("chats", "messages").catch(() => []);
  const msgRows = msgs.map(({ parentId, id, data }) => ({
    id,
    chat_id: parentId,
    sender_id: resolveUid(uidMap, safeStr(data.senderId ?? data.sender_id)) ?? safeStr(data.senderId),
    text: safeStr(data.text ?? data.content),
    type: safeStr(data.type) ?? "text",
    media_url: safeStr(data.mediaUrl),
    read_by: ((data.readBy ?? []) as string[]).map((uid) => resolveUid(uidMap, uid) ?? uid),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("chat_messages", msgRows); addStat("chat_messages", r.inserted); }
  log(`  ✓ chat_messages: ${msgRows.length}`);

  // Support tickets + replies
  const tickets = await getAllDocs("support_tickets").catch(() => []);
  const ticketRows = tickets.map(({ id, data }) => ({
    id,
    user_id: resolveUid(uidMap, safeStr(data.userId ?? data.user_id)),
    subject: safeStr(data.subject),
    description: safeStr(data.description),
    category: safeStr(data.category),
    status: safeStr(data.status) ?? "open",
    assigned_to: resolveUid(uidMap, safeStr(data.assignedTo)),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("support_tickets", ticketRows); }

  const replies = await getAllSubDocs("support_tickets", "replies").catch(() => []);
  const replyRows = replies.map(({ parentId, id, data }) => ({
    id,
    ticket_id: parentId,
    author_id: resolveUid(uidMap, safeStr(data.authorId ?? data.author_id)) ?? safeStr(data.authorId),
    content: safeStr(data.content),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("ticket_replies", replyRows); }
  log(`  ✓ support_tickets: ${ticketRows.length}, replies: ${replyRows.length}`);

  // Promo codes + usage
  const promos = await getAllDocs("promo_codes").catch(() => []);
  const promoRows = promos.map(({ id, data }) => ({
    id,
    code: safeStr(data.code) ?? id,
    creator_id: resolveUid(uidMap, safeStr(data.creatorId)),
    discount_pct: safeNum(data.discountPct),
    discount_xaf: safeNum(data.discountXaf),
    max_uses: safeNum(data.maxUses),
    used_count: safeNum(data.usedCount) ?? 0,
    expires_at: toTimestamp(data.expiresAt),
    is_active: safeBool(data.isActive ?? true),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("promo_codes", promoRows); }

  const promoUsage = await getAllDocs("promo_usage").catch(() => []);
  const usageRows = promoUsage.map(({ id, data }) => ({
    id,
    promo_id: safeStr(data.promoId) ?? "",
    user_id: resolveUid(uidMap, safeStr(data.userId)) ?? safeStr(data.userId),
    entity_type: safeStr(data.entityType),
    entity_id: safeStr(data.entityId),
    used_at: toTimestamp(data.usedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("promo_usage", usageRows); }
  log(`  ✓ promo_codes: ${promoRows.length}, promo_usage: ${usageRows.length}`);

  // Notifications (broadcast)
  const notifs = await getAllDocs("broadcast_notifications").catch(() => []);
  const notifRows = notifs.map(({ id, data }) => ({
    id,
    user_id: resolveUid(uidMap, safeStr(data.userId)),
    title: safeStr(data.title) ?? "",
    body: safeStr(data.body),
    channel: "broadcast",
    data: data.data ?? null,
    is_broadcast: true,
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("notifications", notifRows); }
  log(`  ✓ notifications (broadcast): ${notifRows.length}`);

  // Static content tables
  const contentMap: Array<{ fb: string; pg: string; transform: (d: Record<string, unknown>) => Record<string, unknown> }> = [
    { fb: "blog_posts",   pg: "blog_posts",   transform: (d) => ({ title: d.title, slug: d.slug, content: d.content, image_url: d.imageUrl, published: d.published ?? false, published_at: toTimestamp(d.publishedAt), author_id: resolveUid(uidMap, safeStr(d.authorId)) }) },
    { fb: "faqs",         pg: "faqs",         transform: (d) => ({ question: d.question, answer: d.answer, category: d.category, sort_order: d.sortOrder }) },
    { fb: "travel_deals", pg: "travel_deals", transform: (d) => ({ title: d.title, description: d.description, discount_pct: d.discountPct, expires_at: toTimestamp(d.expiresAt), is_active: d.isActive ?? true }) },
    { fb: "testimonials", pg: "testimonials", transform: (d) => ({ user_id: resolveUid(uidMap, safeStr(d.userId)), content: d.content, rating: d.rating, approved: d.approved ?? false }) },
    { fb: "reviews",      pg: "reviews",      transform: (d) => ({ user_id: resolveUid(uidMap, safeStr(d.userId)), entity_type: d.entityType, entity_id: d.entityId, rating: d.rating, content: d.content, approved: d.approved ?? false }) },
    { fb: "destinations", pg: "destinations", transform: (d) => ({ name: d.name, description: d.description, image_url: d.imageUrl, is_active: d.isActive ?? true }) },
    { fb: "partners",     pg: "partners",     transform: (d) => ({ name: d.name, logo_url: d.logoUrl, website: d.website }) },
  ];

  for (const { fb, pg, transform } of contentMap) {
    const docs = await getAllDocs(fb).catch(() => []);
    const rows = docs.map(({ id, data }) => ({ id, ...transform(data) }));
    if (!DRY_RUN) { await upsertBatch(pg, rows); }
    log(`  ✓ ${fb}: ${rows.length}`);
    addStat(`phase7_${fb}`, rows.length);
  }

  markPhaseComplete("7");
}

// ════════════════════════════════════════════════════════════════
// PHASE 8 — AI + WHATSAPP
// ════════════════════════════════════════════════════════════════

async function phase8(uidMap: UidMap) {
  phaseHeader(8, "AI + WhatsApp");

  const simple: Array<{ fb: string; pg: string; transform: (id: string, d: Record<string, unknown>) => Record<string, unknown> }> = [
    { fb: "jarvis_users",      pg: "jarvis_users",      transform: (id, d) => ({ id, phone: d.phone ?? id, name: d.name, state: d.state ?? null, created_at: toTimestamp(d.createdAt) ?? new Date().toISOString(), updated_at: toTimestamp(d.updatedAt) ?? new Date().toISOString() }) },
    { fb: "jarvis_logs",       pg: "jarvis_logs",       transform: (id, d) => ({ id, event_type: d.eventType ?? d.event_type ?? "webhook", phone: d.phone, payload: d.payload ?? d.data ?? null, level: d.level ?? "info", created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "whatsapp_bookings", pg: "whatsapp_bookings", transform: (id, d) => ({ id, phone: d.phone ?? "", type: d.type, data: d.data ?? null, status: d.status ?? "pending", created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "ai_templates",      pg: "ai_templates",      transform: (id, d) => ({ id, name: d.name, prompt: d.prompt, is_active: d.isActive ?? true, created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "whatsapp_messages", pg: "whatsapp_messages", transform: (id, d) => ({ id, wa_id: d.waId, phone: d.phone, direction: d.direction, type: d.type, content: d.content ?? null, status: d.status ?? "sent", created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "whatsapp_templates",pg: "whatsapp_templates",transform: (id, d) => ({ id, name: safeStr(d.name) ?? id, language: d.language ?? "en", components: d.components ?? null, is_active: d.isActive ?? true, created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "whatsapp_contacts", pg: "whatsapp_contacts", transform: (id, d) => ({ id, phone: safeStr(d.phone) ?? id, name: d.name, opted_in: d.optedIn ?? false, created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
    { fb: "wa_dead_letter",    pg: "wa_dead_letter",    transform: (id, d) => ({ id, payload: d.payload ?? null, error: d.error, retries: d.retries ?? 0, created_at: toTimestamp(d.createdAt) ?? new Date().toISOString() }) },
  ];

  for (const { fb, pg, transform } of simple) {
    const docs = await getAllDocs(fb).catch(() => []);
    const rows = docs.map(({ id, data }) => transform(id, data));
    if (!DRY_RUN) { const r = await upsertBatch(pg, rows); addStat(pg, r.inserted); }
    log(`  ✓ ${fb}: ${rows.length}`);
  }

  // Jarvis chat logs (subcollection)
  const jcl = await getAllSubDocs("jarvis_users", "chat_logs").catch(() => []);
  const jclRows = jcl.map(({ parentId, id, data }) => ({
    id,
    phone: parentId,
    direction: safeStr(data.direction) ?? "inbound",
    message: safeStr(data.message),
    intent: safeStr(data.intent),
    data: data.data ?? null,
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("jarvis_chat_logs", jclRows); }
  log(`  ✓ jarvis_chat_logs: ${jclRows.length}`);

  // Elyft threads + messages
  const threads = await getAllDocs("elyft_threads").catch(() => []);
  const threadRows = threads.map(({ id, data }) => ({
    id,
    user_id: resolveUid(uidMap, safeStr(data.userId)) ?? safeStr(data.userId),
    title: safeStr(data.title),
    model: safeStr(data.model),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("elyft_threads", threadRows); }

  const eMsgs = await getAllSubDocs("elyft_threads", "messages").catch(() => []);
  const eMsgRows = eMsgs.map(({ parentId, id, data }) => ({
    id,
    thread_id: parentId,
    user_id: resolveUid(uidMap, safeStr(data.userId)) ?? safeStr(data.userId),
    role: safeStr(data.role) ?? "user",
    content: safeStr(data.content),
    tokens: safeNum(data.tokens),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("elyft_messages", eMsgRows); }
  log(`  ✓ elyft_threads: ${threadRows.length}, elyft_messages: ${eMsgRows.length}`);

  markPhaseComplete("8");
}

// ════════════════════════════════════════════════════════════════
// PHASE 9 — CREATORS HUB
// ════════════════════════════════════════════════════════════════

async function phase9(uidMap: UidMap) {
  phaseHeader(9, "Creators hub");

  const statsDocs = await getAllDocs("creator_stats").catch(() => []);
  const statsRows = statsDocs.map(({ id, data }) => ({
    user_id: resolveUid(uidMap, id) ?? id,
    clicks: safeNum(data.clicks) ?? 0,
    conversions: safeNum(data.conversions) ?? 0,
    earnings_xaf: safeNum(data.earningsXaf) ?? 0,
    updated_at: toTimestamp(data.updatedAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_stats", statsRows, "user_id"); }
  log(`  ✓ creator_stats: ${statsRows.length}`);

  const milestones = await getAllDocs("creator_milestones").catch(() => []);
  const milestoneRows = milestones.map(({ id, data }) => ({
    id,
    name: safeStr(data.name),
    description: safeStr(data.description),
    target_value: safeNum(data.targetValue),
    reward_xaf: safeNum(data.rewardXaf),
    badge_url: safeStr(data.badgeUrl),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_milestones", milestoneRows); }
  log(`  ✓ creator_milestones: ${milestoneRows.length}`);

  const catalogDocs = await getAllDocs("creator_reward_catalog").catch(() => []);
  const catalogRows = catalogDocs.map(({ id, data }) => ({
    id,
    name: safeStr(data.name),
    description: safeStr(data.description),
    cost_points: safeNum(data.costPoints),
    is_active: safeBool(data.isActive ?? true),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_reward_catalog", catalogRows); }
  log(`  ✓ creator_reward_catalog: ${catalogRows.length}`);

  const payoutDocs = await getAllDocs("creator_payouts").catch(() => []);
  const payoutRows = payoutDocs.map(({ id, data }) => ({
    id,
    user_id: resolveUid(uidMap, safeStr(data.userId ?? id)) ?? safeStr(data.userId),
    amount_xaf: safeNum(data.amountXaf ?? data.amount) ?? 0,
    status: safeStr(data.status) ?? "pending",
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_payouts", payoutRows); }
  log(`  ✓ creator_payouts: ${payoutRows.length}`);

  const refDocs = await getAllDocs("creator_referrals").catch(() => []);
  const refRows = refDocs.map(({ id, data }) => ({
    id,
    referrer_id: resolveUid(uidMap, safeStr(data.referrerId ?? data.referrer_id)) ?? safeStr(data.referrerId),
    referred_id: resolveUid(uidMap, safeStr(data.referredId)),
    code: safeStr(data.code),
    status: safeStr(data.status) ?? "pending",
    bonus_xaf: safeNum(data.bonusXaf),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("creator_referrals", refRows); }
  log(`  ✓ creator_referrals: ${refRows.length}`);

  markPhaseComplete("9");
}

// ════════════════════════════════════════════════════════════════
// PHASE 10 — SETTINGS + AUDIT
// ════════════════════════════════════════════════════════════════

async function phase10(uidMap: UidMap) {
  phaseHeader(10, "Settings + audit logs");

  // /system/settings — flatten Firestore doc to key/value rows
  try {
    const db = getFirestore();
    const settingsDoc = await db.doc("system/settings").get();
    if (settingsDoc.exists) {
      const data = settingsDoc.data() ?? {};
      for (const [key, value] of Object.entries(data)) {
        if (!DRY_RUN) {
          await getPool().query(
            `INSERT INTO public.app_settings (key, value, description)
             VALUES ($1, $2::jsonb, $3)
             ON CONFLICT (key) DO NOTHING`,
            [key, JSON.stringify(value), "Migrated from Firestore"]
          ).catch(() => {});
        }
      }
      log(`  ✓ app_settings from /system/settings: ${Object.keys(data).length} keys`);
    }
  } catch (err) {
    log(`  ⚠ Could not read /system/settings: ${err}`);
  }

  // Audit logs
  const auditDocs = await getAllDocs("audit_logs").catch(() => []);
  const auditRows = auditDocs.map(({ id, data }) => ({
    id,
    actor_id: resolveUid(uidMap, safeStr(data.actorId ?? data.actor_id)),
    action: safeStr(data.action) ?? "",
    target_id: resolveUid(uidMap, safeStr(data.targetId ?? data.target_id)) ?? safeStr(data.targetId),
    entity_type: safeStr(data.entityType),
    metadata: data.metadata ?? null,
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { const r = await upsertBatch("audit_logs", auditRows); addStat("audit_logs", r.inserted); }
  log(`  ✓ audit_logs: ${auditRows.length}`);

  // System roles
  const roleDocs = await getAllDocs("roles").catch(() => []);
  const roleRows = roleDocs.map(({ id, data }) => ({
    id,
    name: safeStr(data.name) ?? id,
    permissions: data.permissions ?? [],
    is_system: safeBool(data.isSystem),
    created_at: toTimestamp(data.createdAt) ?? new Date().toISOString(),
  }));
  if (!DRY_RUN) { await upsertBatch("system_roles", roleRows); }
  log(`  ✓ system_roles: ${roleRows.length}`);

  markPhaseComplete("10");
}

// ════════════════════════════════════════════════════════════════
// PHASE 11 — STORAGE
// ════════════════════════════════════════════════════════════════

async function phase11() {
  phaseHeader(11, "Storage transfer (Firebase → AWS S3)");
  const result = await transferAllFiles(DRY_RUN, log);
  log(`  ✓ Transferred: ${result.transferred}, Skipped: ${result.skipped}, Failed: ${result.failed}`);
  addStat("storage_transferred", result.transferred);
  if (result.errors.length) {
    result.errors.forEach((e) => logError("phase11", e.path, e.error));
  }
  markPhaseComplete("11");
}

// ════════════════════════════════════════════════════════════════
// PHASE 12 — VALIDATION + REPORT
// ════════════════════════════════════════════════════════════════

async function phase12(uidMap: UidMap) {
  phaseHeader(12, "Validation + report");
  const report = await runValidation(uidMap, log);

  if (!DRY_RUN) {
    saveMigrationReport(report, {
      dry_run: DRY_RUN,
      stats,
      total_errors: errors.length,
      uid_map_size: Object.keys(uidMap).length,
    });
  }

  if (report.failed.length === 0) {
    log("\n  ✅ All validation checks passed!");
  } else {
    log(`\n  ⚠️  ${report.failed.length} validation check(s) failed. Review MIGRATION_REPORT.json.`);
  }

  markPhaseComplete("12");
  return report;
}

// ════════════════════════════════════════════════════════════════
// MAIN
// ════════════════════════════════════════════════════════════════

async function main() {
  console.log("\n╔════════════════════════════════════════════════════════╗");
  console.log("║   EataLyft — Firebase → PostgreSQL Migration Engine    ║");
  console.log(`║   Mode: ${DRY_RUN ? "DRY RUN (no writes)" : "LIVE EXECUTION             "} ║`);
  console.log("╚════════════════════════════════════════════════════════╝");

  loadProgress();

  try {
    const shouldRun = (phase: number) =>
      SINGLE_PHASE === null || SINGLE_PHASE === phase;

    if (shouldRun(0) && !isPhaseComplete("0")) await phase0();

    if (!DRY_RUN && !isPhaseComplete("seed")) {
      phaseHeader(0, "Superadmin seed");
      await seedSuperAdmin();
      markPhaseComplete("seed");
    }

    let uidMap: UidMap = loadUidMap();

    if (shouldRun(1) && !isPhaseComplete("1")) uidMap = await phase1();
    else if (shouldRun(1)) { uidMap = loadUidMap(); log("\nPhase 1 already complete — loaded uid_map from disk."); }

    if (shouldRun(2)  && !isPhaseComplete("2"))  await phase2(uidMap);
    if (shouldRun(3)  && !isPhaseComplete("3"))  await phase3(uidMap);
    if (shouldRun(4)  && !isPhaseComplete("4"))  await phase4(uidMap);
    if (shouldRun(5)  && !isPhaseComplete("5"))  await phase5(uidMap);
    if (shouldRun(6)  && !isPhaseComplete("6"))  await phase6(uidMap);
    if (shouldRun(7)  && !isPhaseComplete("7"))  await phase7(uidMap);
    if (shouldRun(8)  && !isPhaseComplete("8"))  await phase8(uidMap);
    if (shouldRun(9)  && !isPhaseComplete("9"))  await phase9(uidMap);
    if (shouldRun(10) && !isPhaseComplete("10")) await phase10(uidMap);
    if (shouldRun(11) && !isPhaseComplete("11")) await phase11();
    if (shouldRun(12) && !isPhaseComplete("12")) await phase12(uidMap);

    console.log("\n═══════════════════════════════════════");
    console.log("  Migration complete!");
    console.log(`  Errors: ${errors.length} (see ${ERRORS_FILE})`);
    if (!DRY_RUN) console.log("  Report: MIGRATION_REPORT.json");
    console.log("═══════════════════════════════════════\n");
  } catch (err) {
    console.error("\n✗ Fatal error:", err);
    saveProgress();
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

main();
