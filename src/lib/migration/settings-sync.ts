/**
 * Flatten Firebase settings/config documents into Supabase app_settings rows.
 */
import type { ExportedDoc } from '@/lib/migration/firebase-export';
import type { Pool } from 'pg';
import type { MigrationRowError } from '@/lib/migration/types';
import { withRetries } from '@/lib/migration/retry';

function sanitizeSeg(s: string) {
  return s.replace(/\./g, '_').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\-]/g, '_');
}

/** Rows with keys `{collection}.{docId}.{fieldPath}` flattened with `_`. */
export function flattenDocsToSettingRows(collection: string, docs: ExportedDoc[]) {
  const rows: Array<{ key: string; value: unknown }> = [];
  for (const doc of docs) {
    for (const { keySuffix, val } of flattenLeaves(doc.data, [])) rows.push({
      key: `${collection}.${sanitizeSeg(doc.id)}.${keySuffix}`,
      value: val,
    });
  }
  return rows;
}

function flattenLeaves(
  data: Record<string, unknown>,
  path: string[]
): Array<{ keySuffix: string; val: unknown }> {
  const out: Array<{ keySuffix: string; val: unknown }> = [];
  for (const [k, raw] of Object.entries(data)) {
    const seg = sanitizeSeg(k);
    const next = [...path, seg];

    const isLeaf =
      raw === null || raw === undefined ||
      typeof raw !== 'object' ||
      Array.isArray(raw) ||
      (typeof (raw as { __type?: string }).__type === 'string' && '__type' in (raw as object));

    if (isLeaf) out.push({ keySuffix: next.join('_'), val: raw });
    else out.push(...flattenLeaves(raw as Record<string, unknown>, next));
  }
  return out;
}

export async function migrateAppSettingsBulk(
  pool: Pool | null,
  bundles: Record<string, ExportedDoc[] | undefined>,
  dryRun: boolean,
  errorsOut: MigrationRowError[]
): Promise<number> {
  let written = 0;
  const desc = 'Migrated from Firebase';

  const sources = ['settings', 'config', 'remoteConfig', 'appConfig'] as const;
  for (const src of sources) {
    const docs = bundles[src];
    if (!docs?.length) continue;

    const rows = flattenDocsToSettingRows(src, docs);
    for (const row of rows) {
      try {
        if (dryRun) {
          written++;
          continue;
        }
        if (!pool) throw new Error('No DB pool');
        await withRetries(`app_settings:${row.key}`, async () =>
          pool.query(
            `INSERT INTO public.app_settings (key, value, description)
             VALUES ($1::text, $2::jsonb, $3::text)
             ON CONFLICT (key) DO UPDATE SET
               value = EXCLUDED.value,
               description = EXCLUDED.description`,
            [row.key, JSON.stringify(row.value ?? null), desc]
          )
        );
        written++;
      } catch (e: unknown) {
        errorsOut.push({
          phase: 'settings',
          id: row.key,
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }
  }

  return written;
}
