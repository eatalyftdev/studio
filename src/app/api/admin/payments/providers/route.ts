/**
 * Admin gateway console — provider routing table.
 *
 *   GET   /api/admin/payments/providers — providers ordered by priority with
 *         live health (isHealthy probe), DB state, and breaker snapshot.
 *   PATCH /api/admin/payments/providers — { name, enabled?, priority? }
 *         Toggle a provider or reorder priority. Mutations are audit-logged.
 *         Writes go to Supabase `payment_providers` (service role).
 *
 * Auth: `transactions` permission (finance group). Rate limited by
 * withAdminAuth (120 req/min/IP). All inputs validated with zod.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { gatewayFor } from '@/lib/payments/providers/gateway';
import { breakerSnapshot } from '@/lib/payments/router';
import type { ProviderRouteConfig } from '@/lib/payments/types';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PROVIDER_NAMES = ['notchpay', 'mesomb'] as const;

const PatchSchema = z.object({
  name: z.enum(PROVIDER_NAMES),
  enabled: z.boolean().optional(),
  priority: z.number().int().min(0).max(1000).optional(),
}).refine((v) => v.enabled !== undefined || v.priority !== undefined, {
  message: 'Nothing to update: provide enabled and/or priority.',
});

interface ProviderRow {
  name: string;
  enabled: boolean;
  priority: number;
  health_status: string;
  last_checked_at: string | null;
  failure_count: number;
  circuit_state: string;
  circuit_opened_at: string | null;
}

function envFallbackRows(): ProviderRow[] {
  return [
    { name: 'notchpay', enabled: true, priority: 1, health_status: 'unknown', last_checked_at: null, failure_count: 0, circuit_state: 'closed', circuit_opened_at: null },
    { name: 'mesomb', enabled: true, priority: 2, health_status: 'unknown', last_checked_at: null, failure_count: 0, circuit_state: 'closed', circuit_opened_at: null },
  ];
}

async function loadRows(): Promise<{ rows: ProviderRow[]; source: 'db' | 'env-fallback' }> {
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (!sb) return { rows: envFallbackRows(), source: 'env-fallback' };
    const { data, error } = await sb
      .from('payment_providers')
      .select('name,enabled,priority,health_status,last_checked_at,failure_count,circuit_state,circuit_opened_at')
      .order('priority', { ascending: true });
    if (error || !data || data.length === 0) return { rows: envFallbackRows(), source: 'env-fallback' };
    return { rows: data as ProviderRow[], source: 'db' };
  } catch {
    return { rows: envFallbackRows(), source: 'env-fallback' };
  }
}

async function probeHealthy(name: string): Promise<{ healthy: boolean; latencyMs: number }> {
  const t0 = Date.now();
  try {
    const gw = gatewayFor(name);
    if (!gw) return { healthy: false, latencyMs: Date.now() - t0 };
    const healthy = await Promise.race([
      gw.isHealthy(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 8000)),
    ]);
    return { healthy, latencyMs: Date.now() - t0 };
  } catch {
    return { healthy: false, latencyMs: Date.now() - t0 };
  }
}

export const GET = withAdminAuth(async (_req: NextRequest) => {
  const { rows, source } = await loadRows();
  const breakers = breakerSnapshot();
  const providers: ProviderRouteConfig[] = await Promise.all(
    rows.map(async (r) => {
      const probe = await probeHealthy(r.name);
      const mem = breakers[r.name];
      return {
        name: r.name,
        enabled: r.enabled,
        priority: r.priority,
        healthStatus: (probe.healthy ? 'operational' : 'outage') as ProviderRouteConfig['healthStatus'],
        lastCheckedAt: new Date().toISOString(),
        failureCount: r.failure_count,
        circuitState: (mem?.status ?? r.circuit_state ?? 'closed') as ProviderRouteConfig['circuitState'],
        circuitOpenedAt: r.circuit_opened_at,
      };
    })
  );
  return NextResponse.json({ providers, source, latencyNote: 'Health probes run live per request (≤8s each).' });
}, 'transactions');

export const PATCH = withAdminAuth(async (req: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = PatchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'INVALID_INPUT' }, { status: 400 });
  }
  const { name, enabled, priority } = parsed.data;

  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) {
    return NextResponse.json(
      { error: 'DB_OFFLINE', message: 'Supabase is not configured — routing config cannot be persisted.' },
      { status: 503 }
    );
  }
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (enabled !== undefined) patch.enabled = enabled;
  if (priority !== undefined) patch.priority = priority;
  const { error } = await sb.from('payment_providers').update(patch).eq('name', name);
  if (error) {
    return NextResponse.json({ error: 'DB_WRITE_FAILED', message: error.message }, { status: 500 });
  }
  logger.info('payment_provider_updated', {
    route: '/api/admin/payments/providers',
    userId: auth.uid,
    extra: { name, enabled, priority },
  });
  return NextResponse.json({ success: true, name, enabled, priority });
}, 'transactions');
