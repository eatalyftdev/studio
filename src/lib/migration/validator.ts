import type { Pool } from "pg";
import type { FirebaseExportPayload, SerializedAuthUser } from "@/lib/migration/firebase-export";
import type { MigrationCheck, MigrationReport } from "@/lib/migration/types";

function num(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function runMigrationValidator(opts: {
  pool: Pool | null;
  dryRun: boolean;
  firebaseAuthUsers: SerializedAuthUser[];
  exportPayload: FirebaseExportPayload;
  uidMappedCount: number;
  settingsWritesReported: number;
}): Promise<MigrationReport> {
  const notes: string[] = [];
  const checks: MigrationCheck[] = [];

  const eligibleFb = opts.firebaseAuthUsers.filter((u) => !u.disabled && !!u.email?.trim()).length;

  let fbWalletSum = 0;
  for (const wb of opts.exportPayload.wallets) fbWalletSum += num(wb.data.balance);

  if (opts.dryRun || !opts.pool) {
    notes.push("Dry-run or missing PostgreSQL pool — SQL validations skipped.");
    return {
      firebaseAuthCount: opts.firebaseAuthUsers.length,
      supabaseProfileCountMatch: false,
      walletCountOk: false,
      walletBalanceSumMatch: false,
      appSettingsKeysOk: false,
      sampleIntegrityOk: false,
      checks: [
        { id: "skiplive", label: "Live validations skipped", pass: false, detail: "dry_run_or_no_pool" },
      ],
      notes,
    };
  }

  const pool = opts.pool;

  const profRows = await pool.query("SELECT COUNT(*)::bigint AS n FROM public.profiles");
  const pgProfiles = Number(profRows.rows[0]?.n ?? 0);

  const walletsRows = await pool.query("SELECT COUNT(*)::bigint AS n FROM public.wallets");
  const pgWallets = Number(walletsRows.rows[0]?.n ?? 0);

  const balRows = await pool.query(
    "SELECT COALESCE(SUM(balance),0)::numeric AS s FROM public.wallets"
  );
  const pgBalSum = Number(balRows.rows[0]?.s ?? 0);

  checks.push({
    id: "profiles_vs_auth_eligible",
    label: `Supabase profiles (${pgProfiles}) vs migratable Firebase users (${eligibleFb})`,
    pass: pgProfiles >= eligibleFb,
    detail: `uid_mapped=${opts.uidMappedCount}`,
  });

  checks.push({
    id: "wallet_rows",
    label: `Wallets (${pgWallets}) vs profiles (${pgProfiles})`,
    pass: pgWallets >= pgProfiles,
  });

  checks.push({
    id: "wallet_balance_totals",
    label: `PG sum(balance)=${pgBalSum} vs Firestore=${fbWalletSum}`,
    pass: Math.abs(pgBalSum - fbWalletSum) < 0.02,
    detail: `diff=${Math.abs(pgBalSum - fbWalletSum)}`,
  });

  const sc = await pool.query("SELECT COUNT(*)::bigint AS n FROM public.app_settings");
  const settingsCnt = Number(sc.rows[0]?.n ?? 0);
  checks.push({
    id: "app_settings_minimum",
    label: `app_settings rows (${settingsCnt})`,
    pass: settingsCnt >= 1,
    detail: `reported_writes=${opts.settingsWritesReported}`,
  });

  let sampleIntegrityOk = true;
  const eligible = opts.firebaseAuthUsers.filter((u) => !u.disabled && !!u.email?.trim());
  const sample = [...eligible].sort(() => Math.random() - 0.5).slice(0, Math.min(5, eligible.length));

  for (const u of sample) {
    try {
      const pr = await pool.query(
        "SELECT id::uuid FROM public.profiles WHERE firebase_uid = $1 OR email ILIKE $2 LIMIT 1",
        [u.uid, u.email!.trim()]
      );
      const pid = pr.rows[0]?.id as string | undefined;
      if (!pid) {
        sampleIntegrityOk = false;
        continue;
      }
      const wq = await pool.query(
        "SELECT balance::numeric FROM public.wallets WHERE user_id = $1 LIMIT 1",
        [pid]
      );
      const fxw = opts.exportPayload.wallets.find((w) => w.walletId === u.uid);
      const fbBal = num(fxw?.data.balance);
      const pgBal = num(wq.rows[0]?.balance);
      if (wq.rows.length === 0 || Math.abs(fbBal - pgBal) > 0.02) sampleIntegrityOk = false;

      const ftx = fxw?.transactions?.length ?? 0;
      if (ftx > 0) {
        const tc = await pool.query(
          "SELECT COUNT(*)::bigint AS n FROM public.wallet_transactions WHERE user_id = $1",
          [pid]
        );
        if (Number(tc.rows[0]?.n ?? 0) === 0) sampleIntegrityOk = false;
      }
    } catch {
      sampleIntegrityOk = false;
    }
  }

  const supabaseProfileCountMatch =
    !!(checks.find((c) => c.id === "profiles_vs_auth_eligible")?.pass);
  const walletCountOk = !!(checks.find((c) => c.id === "wallet_rows")?.pass);
  const walletBalanceSumMatch = !!(checks.find((c) => c.id === "wallet_balance_totals")?.pass);
  const appSettingsKeysOk = !!(checks.find((c) => c.id === "app_settings_minimum")?.pass);

  return {
    firebaseAuthCount: opts.firebaseAuthUsers.length,
    supabaseProfileCountMatch,
    walletCountOk,
    walletBalanceSumMatch,
    appSettingsKeysOk,
    sampleIntegrityOk,
    checks,
    notes,
  };
}
