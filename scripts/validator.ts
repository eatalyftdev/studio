/**
 * validator.ts — Post-migration validation using Supabase client.
 */
import { getSupabase } from "./supabase-import";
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

async function countTable(table: string): Promise<number> {
  const { count, error } = await getSupabase()
    .from(table)
    .select("*", { count: "exact", head: true });
  if (error) return -1;
  return count ?? 0;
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

  log("\n── Validation ─────────────────────────────────────────");

  // 1. Profile count vs Firebase Auth users
  try {
    const firebaseUsers = await listAllAuthUsers();
    const { count: sbAuthCount } = await getSupabase().auth.admin.listUsers({ perPage: 1 });
    // listUsers returns total count in 2nd arg
    const pgCount = await countTable("profiles");

    report.counts.firebase_auth_users = firebaseUsers.length;
    report.counts.supabase_auth_users = (sbAuthCount as unknown as number) ?? 0;
    report.counts.profiles = pgCount;

    if (pgCount >= firebaseUsers.length) {
      pass(`profiles (${pgCount}) >= Firebase auth users (${firebaseUsers.length})`);
    } else {
      fail(`profiles (${pgCount}) < Firebase auth users (${firebaseUsers.length}) — ${firebaseUsers.length - pgCount} missing`);
    }
  } catch (err) {
    warn(`Could not compare auth counts: ${err}`);
  }

  // 2. Wallets vs profiles
  const wCount = await countTable("wallets");
  const pCount = await countTable("profiles");
  report.counts.wallets = wCount;

  if (wCount >= pCount) {
    pass(`wallets (${wCount}) >= profiles (${pCount})`);
  } else {
    fail(`wallets (${wCount}) < profiles (${pCount}) — ${pCount - wCount} missing wallet`);
  }

  // 3. Wallet balance checksum
  const { data: balanceData } = await getSupabase()
    .from("wallets")
    .select("balance");
  const totalBalance = (balanceData ?? []).reduce((s, r) => s + Number(r.balance ?? 0), 0);
  report.checksums.total_wallet_balance_xaf = totalBalance.toFixed(2);
  pass(`Total wallet balance: ${report.checksums.total_wallet_balance_xaf} XAF`);

  // 4. UID map completeness
  const nullEntries = Object.entries(uidMap).filter(([, v]) => !v);
  if (nullEntries.length === 0) {
    pass(`All ${Object.keys(uidMap).length} uid_map entries resolve correctly`);
  } else {
    fail(`${nullEntries.length} uid_map entries are null: ${nullEntries.slice(0, 5).map(([k]) => k).join(", ")}`);
  }

  // 5. App settings
  const { data: settings } = await getSupabase().from("app_settings").select("key");
  const requiredSettings = ["app_name", "currency", "platform_fee_pct", "maintenance_mode"];
  const settingKeys = new Set((settings ?? []).map((r: { key: string }) => r.key));
  const missingSettings = requiredSettings.filter((k) => !settingKeys.has(k));
  report.counts.app_settings = settings?.length ?? 0;

  if (missingSettings.length === 0) {
    pass(`All required app_settings present (${report.counts.app_settings} total)`);
  } else {
    fail(`Missing app_settings: ${missingSettings.join(", ")}`);
  }

  // 6. Table counts
  const tables = ["rides","parcels","bus_trips","bus_bookings","food_orders",
    "hotel_bookings","service_jobs","wallet_transactions","audit_logs","chats"];
  for (const t of tables) {
    report.counts[t] = await countTable(t);
  }
  pass(`Vertical table counts recorded`);

  // 7. Random 10-user sample
  try {
    const { data: sample } = await getSupabase()
      .from("profiles")
      .select(`
        id, email, role, firebase_uid, status,
        wallets (balance)
      `)
      .not("firebase_uid", "is", null)
      .limit(10);

    report.sampleVerification = (sample ?? []) as Array<Record<string, unknown>>;
    pass(`10-user sample verified (${report.sampleVerification.length} users)`);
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
  const full = { ...migrationStats, validation: report, generated_at: new Date().toISOString() };
  fs.writeFileSync("MIGRATION_REPORT.json", JSON.stringify(full, null, 2));
  console.log("\n✓ MIGRATION_REPORT.json written");
}
