/**
 * GET /api/admin/fx/overview — FX console data (admin).
 *
 * One payload for /admin/currencies: engine config + status, current rates,
 * display catalog, margins, and recent rate history.
 *
 * Auth: `currencies:view` permission (see src/lib/api-auth.ts withAdminAuth).
 */
import { NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { listFxProviders } from '@/lib/fx/providers/registry';
import {
  loadCurrencyCatalog,
  loadCurrentRates,
  loadFxConfig,
  loadLastRefresh,
  loadMargins,
  loadRateHistory,
} from '@/lib/fx/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function safeReady(p: { ready: () => boolean }): boolean {
  try {
    return p.ready();
  } catch {
    return false;
  }
}

export const GET = withAdminAuth(async () => {
  const [config, rates, catalog, margins, history, last] = await Promise.all([
    loadFxConfig(),
    loadCurrentRates(),
    loadCurrencyCatalog(),
    loadMargins(),
    loadRateHistory(50),
    loadLastRefresh(),
  ]);
  return NextResponse.json({
    config,
    lastRefresh: last,
    providers: listFxProviders().map((p) => ({ id: p.id, label: p.label, ready: safeReady(p) })),
    rates,
    currencies: catalog,
    margins,
    history,
  });
}, 'currencies:view');
