/**
 * Firebase Storage transfer — not used by EataLyft.
 * Files are stored in AWS S3; this step is intentionally skipped.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UidMap } from '@/lib/migration/uid-map';

export async function transferAllFirebaseBucketsToSupabase(opts: {
  supabaseAdmin: SupabaseClient;
  uidMap?: UidMap;
  emit: (m: string, level?: 'ok' | 'warn' | 'error' | 'info') => void;
  dryRun: boolean;
}): Promise<{ ok: number; fail: number }> {
  opts.emit('Storage transfer skipped — Firebase Storage not used (files live in AWS S3).', 'info');
  return { ok: 0, fail: 0 };
}
