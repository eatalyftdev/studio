/**
 * GET /api/admin/system/languages — EN/FR locale coverage (Phase 3).
 *
 * Reads `src/locales/en.json` + `fr.json` server-side and reports total
 * keys, missing keys per language, and extra keys. Read-only by design —
 * translators edit the JSON files, this page audits them.
 * Auth: `settings` permission.
 */
import { NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withAdminAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async () => {
  const dir = join(process.cwd(), 'src', 'locales');
  const [enRaw, frRaw] = await Promise.all([
    readFile(join(dir, 'en.json'), 'utf8').catch(() => '{}'),
    readFile(join(dir, 'fr.json'), 'utf8').catch(() => '{}'),
  ]);
  let en: Record<string, unknown> = {};
  let fr: Record<string, unknown> = {};
  try {
    en = JSON.parse(enRaw);
  } catch {
    return NextResponse.json({ error: 'EN_PARSE_FAILED' }, { status: 500 });
  }
  try {
    fr = JSON.parse(frRaw);
  } catch {
    return NextResponse.json({ error: 'FR_PARSE_FAILED' }, { status: 500 });
  }
  const enKeys = new Set(Object.keys(en));
  const frKeys = new Set(Object.keys(fr));
  return NextResponse.json({
    enTotal: enKeys.size,
    frTotal: frKeys.size,
    missingInFr: [...enKeys].filter((k) => !frKeys.has(k)),
    missingInEn: [...frKeys].filter((k) => !enKeys.has(k)),
  });
}, 'settings');
