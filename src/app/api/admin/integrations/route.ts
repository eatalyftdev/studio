/**
 * GET /api/admin/integrations — provider cards + MASKED metadata (Phase 6).
 *
 * Returns the static catalog plus per-environment key metadata
 * (hint_last4, status, version, test timestamps). Secret VALUES never
 * leave the server. Auth: super_admin or `integrations:manage`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { PROVIDER_CATALOG } from '@/lib/integrations/catalog';
import { requireVaultAdmin } from '@/lib/integrations/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/admin/integrations', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const caller = await requireVaultAdmin(request);
  if (caller instanceof NextResponse) return caller;

  const db = getAdminFirestore();
  let rows: Array<Record<string, unknown>> = [];
  if (db) {
    const snap = await db.collection('integration_credentials').get();
    rows = snap.docs.map((d) => d.data());
  }
  const byProviderEnv = new Map<string, Array<Record<string, unknown>>>();
  for (const r of rows) {
    const k = `${r.provider}:${r.environment}`;
    const list = byProviderEnv.get(k) ?? [];
    list.push(r);
    byProviderEnv.set(k, list);
  }
  return NextResponse.json({
    providers: PROVIDER_CATALOG.map((p) => ({
      id: p.id,
      label: p.label,
      description: p.description,
      fields: p.fields,
      webhookPath: p.webhookPath ?? null,
      testable: p.testable,
      instructions: p.instructions,
      envs: (['sandbox', 'production'] as const).map((env) => ({
        environment: env,
        keys: byProviderEnv.get(`${p.id}:${env}`) ?? [],
      })),
    })),
  });
}
