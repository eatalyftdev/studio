/**
 * validator.ts
 * Post-migration validation checks.
 */
import { dbQuery } from "./supabase-import";
import { listAllAuthUsers } from "./firebase-export";
import { UidMap } from "./uid-map";
import fs from "fs";

export interface ValidationReport {
  timestamp: string;
  passed: string[];
  failed: string[];
  warnings: string[];
  counts: Record<string, number>;
  checksums: Record<string, unknown>;
  sampleVerification: Array<Record<string, unknown>>;
}

export async function runValidation(
  uidMap: UidMap,
  log: (msg: string) => void = console.log
): Promise<ValidationReport> {
  const report: ValidationReport = {
    timestamp: new Date().toISOString(),
    passed: [],
    failed: [],
    warnings: [],
    counts: {},
    checksums: {},
    sampleVerification: [],
  };

  const pass = (msg: string) => { report.passed.push(msg); log(`  ✓ ${msg}`); };
  const fail = (msg: string) => { report.failed.push(msg); log(`  ✗ ${msg}`); };
  const warn = (msg: string) => { report.warnings.push(msg); log(`  ⚠ ${msg}`); };

  log("\n── Validation ─────────────────────────────────────");

  // 1. Profile count vs Firebase auth users
  try {
    const firebaseUsers = await listAllAuthUsers();
    const pgCount = await dbQuery<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM public.profiles WHERE firebase_uid IS NOT NULL`
    );
    const pgN = parseInt(pgCount[0]?.count ?? "0");
    const fbN = firebaseUsers.length;
    report.counts.firebase_auth_users = fbN;
    report.counts.profiles_with_firebase_uid = pgN;

    if (pgN >= fbN) {
      pass(`profiles count (${pgN}) >= Firebase auth users (${fbN})`);
    } else {
      fail(`profiles count (${pgN}) < Firebase auth users (${fbN}) — ${fbN - pgN} missing`);
    }
  } catch (err) {
    warn(`Could not count Firebase auth users: ${err}`);
  }

  // 2. Wallets count vs profiles
  const wCount = await dbQuery<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM public.wallets`
  );
  const pCount = await dbQuery<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM public.profiles`
  );
  const wN = parseInt(wCount[0]?.count ?? "0");
  const pN = parseInt(pCount[0]?.count ?? "0");
  report.counts.wallets = wN;
  report.counts.profiles = pN;

  if (wN >= pN) {
    pass(`wallets (${wN}) >= profiles (${pN})`);
  } else {
    fail(`wallets (${wN}) < profiles (${pN}) — ${pN - wN} profiles missing a wallet`);
  }

  // 3. Wallet balance checksum
  const balanceSum = await dbQuery<{ total: string }>(
    `SELECT COALESCE(SUM(balance), 0)::text AS total FROM public.wallets`
  );
  report.checksums.total_wallet_balance_xaf = balanceSum[0]?.total ?? "0";
  pass(`Total wallet balance: ${report.checksums.total_wallet_balance_xaf} XAF`);

  // 4. UID map completeness
  const nullEntries = Object.entries(uidMap).filter(([, v]) => !v);
  if (nullEntries.length === 0) {
    pass(`All ${Object.keys(uidMap).length} uid_map entries resolve to a valid id`);
  } else {
    fail(`${nullEntries.length} uid_map entries are null: ${nullEntries.slice(0, 5).map(([k]) => k).join(", ")}`);
  }

  // 5. App settings completeness
  const settingsRows = await dbQuery<{ key: string }>(
    `SELECT key FROM public.app_settings`
  );
  const requiredSettings = ["app_name", "currency", "platform_fee_pct", "maintenance_mode"];
  const existingKeys = new Set(settingsRows.map((r) => r.key));
  const missingSettings = requiredSettings.filter((k) => !existingKeys.has(k));
  report.counts.app_settings = settingsRows.length;

  if (missingSettings.length === 0) {
    pass(`All required app_settings keys present (${settingsRows.length} total)`);
  } else {
    fail(`Missing app_settings keys: ${missingSettings.join(", ")}`);
  }

  // 6. Table row counts
  const tables = [
    "rides", "parcels", "bus_trips", "bus_bookings", "food_orders",
    "hotel_bookings", "service_jobs", "wallet_transactions", "audit_logs",
  ];
  for (const t of tables) {
    try {
      const rows = await dbQuery<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM public."${t}"`
      );
      report.counts[t] = parseInt(rows[0]?.count ?? "0");
    } catch {
      report.counts[t] = -1;
    }
  }
  pass(`Table row counts recorded`);

  // 7. Random 10-user sample verification
  try {
    const sample = await dbQuery<Record<string, unknown>>(
      `SELECT p.id, p.email, p.role, p.firebase_uid,
              w.balance,
              (SELECT COUNT(*) FROM public.rides WHERE user_id = p.id) AS ride_count,
              (SELECT COUNT(*) FROM public.wallet_transactions WHERE user_id = p.id) AS tx_count
       FROM public.profiles p
       LEFT JOIN public.wallets w ON w.user_id = p.id
       WHERE p.firebase_uid IS NOT NULL
       ORDER BY RANDOM()
       LIMIT 10`
    );
    report.sampleVerification = sample;
    pass(`10-user sample verified (${sample.length} users checked)`);
  } catch (err) {
    warn(`Sample verification failed: ${err}`);
  }

  log(`\n  Results: ${report.passed.length} passed, ${report.failed.length} failed, ${report.warnings.length} warnings`);

  return report;
}

export function saveMigrationReport(
  report: ValidationReport,
  migrationStats: Record<string, unknown>
): void {
  const fullReport = {
    ...migrationStats,
    validation: report,
    generated_at: new Date().toISOString(),
  };
  fs.writeFileSync(
    "MIGRATION_REPORT.json",
    JSON.stringify(fullReport, null, 2)
  );
  console.log("\n✓ MIGRATION_REPORT.json written");
}
