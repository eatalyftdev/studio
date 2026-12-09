'use client';

import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, StatusBadge } from '@/components/admin/admin-ui';

type CatalogPayload = { success: boolean; items: unknown[]; scope?: string };
type PackagePayload = { success: boolean; items: unknown[]; direction: string };
type MavianceStatus = {
  success: boolean;
  configured: boolean;
  webhookSecretConfigured: boolean;
  environment: string;
};

function countItems(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object' && Array.isArray((value as any).items)) {
    return (value as any).items.length;
  }
  return 0;
}

function DataPanel({ title, value, loading }: { title: string; value: unknown; loading: boolean }) {
  return (
    <section className="min-w-0 rounded-2xl border p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-xs text-muted-foreground">{loading ? 'Loading…' : `${countItems(value)} entries`}</span>
      </div>
      <pre className="max-h-96 overflow-auto rounded-xl bg-muted/50 p-3 text-xs leading-relaxed">
        {loading ? 'Loading live Maviance catalogue…' : JSON.stringify(value ?? [], null, 2)}
      </pre>
    </section>
  );
}

export default function MavianceAdminPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [merchants, setMerchants] = React.useState<CatalogPayload | null>(null);
  const [collections, setCollections] = React.useState<PackagePayload | null>(null);
  const [payouts, setPayouts] = React.useState<PackagePayload | null>(null);
  const [status, setStatus] = React.useState<MavianceStatus | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const statusResult = await call<MavianceStatus>('/api/admin/payments/maviance-status');
      setStatus(statusResult);
      if (!statusResult.configured) {
        setMerchants(null);
        setCollections(null);
        setPayouts(null);
        setError('MAVIANCE_NOT_CONFIGURED');
        return;
      }
      const [merchantResult, collectionResult, payoutResult] = await Promise.all([
        call<CatalogPayload>('/api/maviance/catalog'),
        call<PackagePayload>('/api/maviance/collection-packages'),
        call<PackagePayload>('/api/maviance/payout-packages'),
      ]);
      setMerchants(merchantResult);
      setCollections(collectionResult);
      setPayouts(payoutResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Maviance catalogue could not be loaded.');
      setMerchants(null);
      setCollections(null);
      setPayouts(null);
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    if (!isChecking) load().catch(() => {});
  }, [isChecking, load]);

  if (isChecking) return <p className="text-sm text-muted-foreground">Checking access…</p>;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Maviance / Smobilpay"
        sub="Live account-specific catalogue discovery. Payment collection, payout execution and fulfilment are not enabled in this release."
      />
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={status?.configured && merchants && collections && payouts ? 'connected' : 'not verified'} />
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          Maviance is in catalogue-discovery mode only. Do not enable customer payment or payout flows until quote, collect, verification, MariaDB ledger settlement and callback matching pass sandbox acceptance tests.
        </div>
        <span className="text-xs text-muted-foreground">Environment: {status?.environment ?? 'unknown'}</span>
        <button
          type="button"
          onClick={() => load()}
          disabled={loading}
          className="rounded-xl border px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Refresh live catalogues'}
        </button>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          {error}. Configure the Maviance staging credentials on the server, then refresh.
        </p>
      )}
      {status?.configured && !status.webhookSecretConfigured && (
        <p role="alert" className="rounded-xl border border-warning/40 bg-warning-soft/40 px-4 py-3 text-sm">
          API credentials are present, but MAVIANCE_WEBHOOK_SECRET is missing. Do not enable payment collection until callback signature verification is configured.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <DataPanel title="Enabled merchants and services" value={merchants?.items} loading={loading} />
        <DataPanel title="Cashout / collection packages" value={collections?.items} loading={loading} />
        <DataPanel title="Cashin / payout packages" value={payouts?.items} loading={loading} />
      </div>
      <p className="text-xs text-muted-foreground">
        Catalogue entries are account-specific. Only services returned by this live catalogue should be enabled in customer bill-pay, airtime, data, voucher and subscription flows.
      </p>
    </div>
  );
}
