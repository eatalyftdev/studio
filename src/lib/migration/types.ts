/**
 * SSE + migration orchestration payloads (serialized as JSON lines / SSE `data`).
 */

export type LogLevel = 'info' | 'ok' | 'warn' | 'error';

export type MigrateSsePayload =
  | { type: 'log'; message: string; level?: LogLevel; ts?: string }
  | { type: 'progress'; step: number; steps: number; label: string; pct: number }
  | {
      type: 'complete';
      ok: boolean;
      summary: MigrationSummary;
      report: MigrationReport;
      migrationErrors?: MigrationRowError[];
    }
  | { type: 'error'; message: string };

export interface MigrationSummary {
  migrated: number;
  failed: number;
  skipped: number;
  dryRun: boolean;
  durationMs: number;
}

export interface MigrationReport {
  firebaseAuthCount: number;
  supabaseProfileCountMatch: boolean;
  walletCountOk: boolean;
  walletBalanceSumMatch: boolean;
  appSettingsKeysOk: boolean;
  sampleIntegrityOk: boolean;
  checks: MigrationCheck[];
  notes: string[];
}

export interface MigrationCheck {
  id: string;
  label: string;
  pass: boolean;
  detail?: string;
}

export interface MigrationRowError {
  phase: string;
  id: string;
  message: string;
}

/** Matches GET `/api/migrate/stats` JSON (aligned with MigrationQuickStats). */
export interface MigrateStatsResponse {
  firebaseUsers: number;
  firestoreDocs: number;
  storageFiles: number;
  settingsDocs: number;
}

/** Legacy alias kept for callers expecting `ExportStats`. */
export type ExportStats = MigrateStatsResponse;

export interface MigrateRunBody {
  dryRun?: boolean;
  sendResetEmails?: boolean;
}
