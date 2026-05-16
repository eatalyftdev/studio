/**
 * Migrate objects from Firebase Storage buckets into Supabase Storage.
 */
import { withRetries } from '@/lib/migration/retry';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UidMap } from '@/lib/migration/uid-map';

function mapBucketToDestination(bucketId: string): { bucket: string; isPublic?: boolean } {
  const b = bucketId.toLowerCase();
  if (/profile-photo|avatars?/.test(b)) return { bucket: 'avatars', isPublic: true };
  if (/document|files?/.test(b)) return { bucket: 'documents', isPublic: false };
  return { bucket: 'migrated-files', isPublic: false };
}

function rewritePathWithUid(path: string, uidMap: UidMap): string {
  const parts = path.split('/');
  return parts.map((p) => uidMap.get(p) ?? p).join('/');
}

export async function transferAllFirebaseBucketsToSupabase(opts: {
  supabaseAdmin: SupabaseClient;
  uidMap?: UidMap;
  emit: (m: string, level?: 'ok' | 'warn' | 'error' | 'info') => void;
  dryRun: boolean;
}): Promise<{ ok: number; fail: number }> {
  const { uidMap } = opts;
  let ok = 0;
  let fail = 0;

  try {
    const { getStorage } = await import('firebase-admin/storage');
    const { getApps } = await import('firebase-admin/app');

    if (getApps().length === 0) {
      opts.emit('Firebase app not initialized; skipping Storage transfer.', 'warn');
      return { ok: 0, fail: 0 };
    }

    const storage = getStorage();
    const [buckets] = await withRetries('storage.getBuckets', async () => storage.getBuckets());

    for (const bucket of buckets) {
      const dest = mapBucketToDestination(bucket.name.replace(/[^\w.-]/gi, '').toLowerCase());

      /** Stream files sequentially to avoid exhausting memory */
      const filesArr: any[] = [];
      await new Promise<void>((resolve, reject) => {
        const stream = bucket.getFilesStream({ autoPaginate: true });
        stream.on('data', (file) => filesArr.push(file));
        stream.on('error', reject);
        stream.on('end', () => resolve());
      }).catch(() => {});

      for (const file of filesArr) {
        const fullPath =
          uidMap ?
            rewritePathWithUid(`${file.metadata.name}`, uidMap)
          : (file.metadata.name || 'unknown');

        try {
          if (opts.dryRun) {
            opts.emit(`[DRY RUN] Would copy gs://${bucket.name}/${file.metadata.name} → ${dest.bucket}/${fullPath}`, 'info');
            ok++;
            continue;
          }

          const [buff] = await withRetries(`dl:${file.metadata.name}`, async () => file.download());
          const contentType =
            file.metadata.contentType || 'application/octet-stream';

          const { error } = await withRetries(`up:${dest.bucket}:${fullPath}`, async () =>
            opts.supabaseAdmin.storage.from(dest.bucket).upload(fullPath, buff as Buffer, {
              upsert: true,
              contentType,
              cacheControl: '3600',
            })
          );
          if (error) throw error;

          opts.emit(`✓ storage → ${dest.bucket}/${fullPath}`, 'ok');
          ok++;
        } catch (e: unknown) {
          fail++;
          const msg =
            e instanceof Error ? e.message
            : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message)
            : String(e);
          opts.emit(`⚠ photo/file upload failed (${file.metadata.name || ''}): ${msg}`, 'warn');
        }
      }
    }

    return { ok, fail };
  } catch (e: unknown) {
    opts.emit(
      `Storage transfer aborted: ${e instanceof Error ? e.message : String(e)}`,
      'error'
    );
    return { ok, fail };
  }
}
