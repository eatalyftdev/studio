/**
 * Firebase → Supabase migration engine (orchestrates lib/migration/*).
 */
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Pool } from 'pg';
import type { SupabaseClient } from '@supabase/supabase-js';
import { exportAllFromFirebase, type FirebaseExportPayload } from '@/lib/migration/firebase-export';
import type { MigrateSsePayload, MigrationRowError, MigrationReport, MigrationSummary } from '@/lib/migration/types';
import { UidMap } from '@/lib/migration/uid-map';
import { migrateAppSettingsBulk } from '@/lib/migration/settings-sync';
import {
  collectAdminExportedDocs,
  ensureGenericMigratedTable,
  importSingleFirebaseAuthUser,
  pgTableNameForExtras,
  upsertBookingsFromFirestore,
  upsertGenericMigrated,
} from '@/lib/migration/supabase-import';
import { transferAllFirebaseBucketsToSupabase } from '@/lib/migration/storage-transfer';
import { runMigrationValidator } from '@/lib/migration/validator';

const RESERVED = new Set([
  'users',
  'drivers',
  'agents',
  'handymen',
  'nannies',
  'maids',
  'hotels',
  'wallets',
  'settings',
  'config',
  'remoteConfig',
  'appConfig',
  'admin',
  'admins',
  'bookings',
]);

export interface RunEngineOptions {
  dryRun: boolean;
  sendResetEmails: boolean;
  supabaseAdmin: SupabaseClient;
  pool: Pool | null;
  auth: Auth;
  db: Firestore;
  emit: (payload: MigrateSsePayload) => void;
}

export interface EngineResult {
  summary: MigrationSummary;
  report: MigrationReport;
  migrationErrors: MigrationRowError[];
}

function nowLog(
  message: string,
  level: 'info' | 'ok' | 'warn' | 'error' = 'info'
): MigrateSsePayload {
  return { type: 'log', message, level, ts: new Date().toISOString() };
}

function progress(step: number, label: string): MigrateSsePayload {
  const steps = 9;
  return { type: 'progress', step, steps, label, pct: Math.round(((step - 1) / steps) * 100) };
}

async function remapGenericMigratedJson(opts: {
  pool: Pool | null;
  uidMap: UidMap;
  dryRun: boolean;
  errs: MigrationRowError[];
  emit: RunEngineOptions['emit'];
}) {
  const { pool, uidMap, dryRun, errs, emit } = opts;
  if (dryRun || !pool) return;

  let tables: string[] = [];
  try {
    const r = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'migrated_%'`
    );
    tables = r.rows.map((x) => x.tablename).filter((t) => /^migrated_[a-z0-9_]+$/.test(t));
  } catch (e: unknown) {
    errs.push({ phase: 'fk_remap', id: 'list_tables', message: e instanceof Error ? e.message : String(e) });
    return;
  }

  for (const tbl of tables)
    try {
      const rows = await pool.query<{ id: string; data: unknown }>(
        `SELECT id, data FROM public."${tbl}"`
      );
      for (const row of rows.rows) {
        let remapped = uidMap.remapObject(
          JSON.parse(JSON.stringify(row.data)) as Record<string, unknown>
        );
        if (JSON.stringify(remapped) !== JSON.stringify(row.data))
          await pool.query(`UPDATE public."${tbl}" SET data = $2::jsonb WHERE id = $1`, [
            row.id,
            JSON.stringify(remapped),
          ]);
      }
      emit(nowLog(`FK remap complete for ${tbl} (${rows.rows.length} rows)`, 'ok'));
    } catch (e: unknown) {
      errs.push({
        phase: 'fk_remap',
        id: tbl,
        message: e instanceof Error ? e.message : String(e),
      });
      emit(nowLog(`FK remap failed for ${tbl}`, 'warn'));
    }
}

async function probeSyncSettings(emit: RunEngineOptions['emit']): Promise<string> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
  if (!base) {
    const msg = 'NEXT_PUBLIC_SUPABASE_URL missing — skipped sync-settings ping';
    emit(nowLog(msg, 'warn'));
    return msg;
  }
  const url = `${base}/functions/v1/sync-settings`;
  try {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
    });
    const msg =
      res.ok ?
        `sync-settings HTTP ${res.status}`
      : `sync-settings returned HTTP ${res.status} (Edge Function may require a user JWT — see function code)`;

    emit(nowLog(msg, res.ok ? 'ok' : 'warn'));
    return msg;
  } catch (e: unknown) {
    const msg =
      `sync-settings unreachable: ${e instanceof Error ? e.message : String(e)}`;
    emit(nowLog(msg, 'warn'));
    return msg;
  }
}

async function sendMigrationPasswordResets(opts: {
  fx: FirebaseExportPayload;
  supabaseAdmin: SupabaseClient;
  emit: RunEngineOptions['emit'];
  errs: MigrationRowError[];
}) {
  const { fx, supabaseAdmin, emit, errs } = opts;
  const { sendEmail } = await import('@/lib/mail/mailgun');
  for (const u of fx.authUsers) {
    const email = u.email?.trim();
    if (!email || u.disabled) continue;
    try {
      const { data, error } = await supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email,
      });
      if (error || !data?.properties?.action_link) {
        errs.push({
          phase: 'reset_email',
          id: email,
          message: error?.message || 'No action_link from generateLink',
        });
        emit(nowLog(`${email}: recovery link failed`, 'warn'));
        continue;
      }

      const href = data.properties.action_link;
      await sendEmail({
        to: email,
        subject: 'Your EataLyft account was migrated — set a new password',
        html: `
          <p>Your account has been migrated to our new platform.</p>
          <p><a href="${href}">Click here to set your password</a></p>`,
        templateName: 'firebase-migration-reset',
      });
      emit(nowLog(`${email}: password reset email queued`, 'ok'));
    } catch (e: unknown) {
      errs.push({
        phase: 'reset_email',
        id: email,
        message: e instanceof Error ? e.message : String(e),
      });
      emit(nowLog(`${email}: reset email exception`, 'warn'));
    }
  }
}

export async function runFirebaseSupabaseMigration(opts: RunEngineOptions): Promise<EngineResult> {
  const t0 = Date.now();
  const { emit, dryRun, sendResetEmails, supabaseAdmin, pool, auth, db } = opts;

  const migrationErrors: MigrationRowError[] = [];
  let migrated = 0;
  let skipped = 0;
  let failed = 0;
  let settingsWritesReported = 0;

  emit(nowLog(`Starting migration${dryRun ? ' [DRY RUN]' : ''}`, 'info'));

  emit(progress(1, 'Export Firebase snapshot'));
  const fx = await exportAllFromFirebase(auth, db);
  emit(
    nowLog(
      `Exported · auth users: ${fx.authUsers.length} · firestore docs ~${fx.firestoreApproxTotal} · storage files est. ${fx.storageFileCountEstimate}`,
      'ok'
    )
  );

  const uidMap = new UidMap();
  const adminDocs = collectAdminExportedDocs(fx);

  emit(progress(2, 'Import Firebase Auth users'));
  let i = 0;
  const nAuth = fx.authUsers.length;
  for (const payload of fx.authUsers) {
    i++;

    if (i === 1 || i % 40 === 0 || i === nAuth)
      emit(nowLog(`Processing users ${i}/${nAuth}`, 'info'));

    const r = await importSingleFirebaseAuthUser({
      supabaseAdmin,
      pool,
      payload,
      fx,
      dryRun,
      errs: migrationErrors,
      adminDocs,
    });

    if (r.skippedReason) {
      skipped++;
      emit(nowLog(`${payload.email ?? payload.uid} · skipped (${r.skippedReason})`, 'warn'));
    } else if (r.supabaseUid) {
      migrated++;
      if (!dryRun && r.supabaseUid && !String(r.supabaseUid).startsWith('__dry__'))
        uidMap.set(payload.uid, r.supabaseUid);

      emit(nowLog(`${payload.email ?? payload.uid} → imported`, 'ok'));
    } else failed++;
  }

  emit(progress(3, 'Flatten settings into app_settings'));
  settingsWritesReported = await migrateAppSettingsBulk(pool, fx.collectionDocs, dryRun, migrationErrors);
  emit(nowLog(`app_settings logical rows written · ~${settingsWritesReported}`, 'ok'));

  emit(progress(4, 'Generic Firestore collections → migrated_*'));
  const roots = new Set([...Object.keys(fx.collectionDocs), ...fx.detectedRoots]);
  for (const root of roots)
    if (!RESERVED.has(root))
      try {
        const docs = fx.collectionDocs[root] ?? [];
        if (!docs.length) continue;

        const tbl = await pgTableNameForExtras(root);
        await ensureGenericMigratedTable(pool, tbl, dryRun);
        const n = await upsertGenericMigrated(pool, tbl, docs, dryRun);
        emit(nowLog(`${root}: ${n} docs → ${tbl}`, 'info'));
      } catch (e: unknown) {
        migrationErrors.push({
          phase: 'generic_coll',
          id: root,
          message: e instanceof Error ? e.message : String(e),
        });
      }

  emit(progress(5, 'Bookings remap + upsert'));
  const bookingDocs =
    fx.collectionDocs.bookings ?? [];
  await upsertBookingsFromFirestore({
    pool,
    uidMap,
    bookings: bookingDocs,
    dryRun,
    errs: migrationErrors,
  });
  emit(nowLog(`Bookings docs: ${bookingDocs.length}`, 'ok'));

  emit(progress(6, 'Firebase Storage → Supabase Storage'));
  const st = await transferAllFirebaseBucketsToSupabase({
    supabaseAdmin,
    uidMap,
    dryRun,
    emit: (m, lvl) =>
      emit(
        nowLog(
          m,
          lvl === 'error' ?
            'error'
          :
            lvl === 'warn' ?
              'warn'
            :
              lvl === 'ok' ?
                'ok'
              : 'info'
        )
      ),
  });

  emit(
    nowLog(
      `Storage done · uploaded ${st.ok}, failed ${st.fail}`,
      st.fail ? 'warn' : 'ok'
    )
  );

  emit(progress(7, 'Remap JSONB foreign keys inside migrated_*'));
  await remapGenericMigratedJson({ pool, uidMap, dryRun, errs: migrationErrors, emit });

  emit(progress(8, 'Validation + sync-settings probe'));
  const syncNote =
    await probeSyncSettings(emit);
  let report =
    await runMigrationValidator({
      pool,
      dryRun,
      firebaseAuthUsers: fx.authUsers,
      exportPayload: fx,
      uidMappedCount: uidMap.size,
      settingsWritesReported,
    });

  report = { ...report, notes: [...report.notes, syncNote] };

  const allChecksPass =
    report.supabaseProfileCountMatch &&
    report.walletCountOk &&
    report.walletBalanceSumMatch &&
    report.appSettingsKeysOk &&
    report.sampleIntegrityOk;

  emit(
    nowLog(
      `Integrity · profiles:${report.supabaseProfileCountMatch} wallets:${report.walletCountOk} balances:${report.walletBalanceSumMatch} settings:${report.appSettingsKeysOk} sample:${report.sampleIntegrityOk}`,
      allChecksPass ? 'ok' : 'warn'
    )
  );

  emit(progress(9, 'Transactional password-reset emails'));
  if (sendResetEmails && !dryRun && allChecksPass) {
    emit(nowLog('Sending recovery emails (Mailgun)…', 'info'));
    await sendMigrationPasswordResets({ fx, supabaseAdmin, emit, errs: migrationErrors });
  } else if (sendResetEmails)
    emit(
      nowLog(
        dryRun ?
          '[DRY RUN] Skipping transactional reset emails'
        : 'Validation failed — skipping reset emails',
        'warn'
      )
    );

  const durationMs =
    Date.now() - t0;
  emit(
    nowLog(
      `Finished · migrated ${migrated} · skipped ${skipped} · failed user-imports ~${failed} · ${durationMs}ms`,
      failed === 0 ? 'ok' : 'warn'
    )
  );

  const summary: MigrationSummary = {
    migrated,
    failed,
    skipped,
    dryRun,
    durationMs,
  };

  emit({
    type: 'complete',
    ok: !!dryRun || !!allChecksPass,
    summary,
    report,
    migrationErrors:
      migrationErrors.length ? migrationErrors :
      undefined,
  });

  return { summary, report, migrationErrors };

}
