'use client';

import * as React from 'react';
import Link from 'next/link';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader } from '@/components/admin/admin-ui';
import { Input } from '@/components/ui/input';
import { MotionButton } from '@/components/ui/motion-button';

type BoxoCategory = 'esim' | 'giftcards' | 'games' | 'billpay' | 'hotels' | 'other';
type PricingPolicy = {
  version: number;
  platformFeePercent: number;
  boxoMarkupPercent: Record<BoxoCategory, number>;
  boxoCombinedFeeMinPercent: number;
  boxoCombinedFeeMaxPercent: number;
  partnerCommissionPercent: number;
  busBookingFeeMinor: number;
  withdrawalFeeMinor: number;
};

const CATEGORIES: Array<{ key: BoxoCategory; label: string }> = [
  { key: 'esim', label: 'eSIM & Data' },
  { key: 'giftcards', label: 'Gift Cards' },
  { key: 'games', label: 'Games' },
  { key: 'billpay', label: 'Boxo Bill Payments' },
  { key: 'hotels', label: 'Hotels' },
  { key: 'other', label: 'Other Boxo Orders' },
];

const DEFAULT_POLICY: PricingPolicy = {
  version: 1,
  platformFeePercent: 2,
  boxoMarkupPercent: { esim: 2, giftcards: 2, games: 2, billpay: 2, hotels: 2, other: 2 },
  boxoCombinedFeeMinPercent: 3,
  boxoCombinedFeeMaxPercent: 5,
  partnerCommissionPercent: 0,
  busBookingFeeMinor: 200,
  withdrawalFeeMinor: 0,
};

export default function ServicePricingPage() {
  const { call } = useAdminApi();
  const [policy, setPolicy] = React.useState<PricingPolicy>(DEFAULT_POLICY);
  const [loading, setLoading] = React.useState(true);
  const [canManage, setCanManage] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await call<{ policy: PricingPolicy; canManage?: boolean }>('/api/admin/pricing/service-fees');
      setPolicy(result.policy);
      setCanManage(Boolean(result.canManage));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load pricing policy.');
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => { load().catch(() => {}); }, [load]);

  const combinedRate = (category: BoxoCategory) =>
    Number(policy.platformFeePercent) + Number(policy.boxoMarkupPercent[category]);

  const invalidCategory = CATEGORIES.find(({ key }) => {
    const rate = combinedRate(key);
    return !Number.isFinite(rate) || rate < 3 || rate > 5;
  });

  const save = async () => {
    setNotice(null);
    setError(null);
    if (invalidCategory) {
      setError(`${invalidCategory.label}: combined Boxo fees must remain between 3% and 5%.`);
      return;
    }
    setSaving(true);
    try {
      const result = await call<{ policy: PricingPolicy }>('/api/admin/pricing/service-fees', {
        method: 'POST',
        body: JSON.stringify({
          version: policy.version,
          platformFeePercent: Number(policy.platformFeePercent),
          boxoMarkupPercent: Object.fromEntries(
            CATEGORIES.map(({ key }) => [key, Number(policy.boxoMarkupPercent[key])]),
          ),
          partnerCommissionPercent: Number(policy.partnerCommissionPercent),
          busBookingFeeMinor: Math.floor(Number(policy.busBookingFeeMinor)),
          withdrawalFeeMinor: Math.floor(Number(policy.withdrawalFeeMinor)),
        }),
      });
      setPolicy(result.policy);
      setNotice('Pricing policy saved. New orders will use this version; existing orders keep their original fee snapshot.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save pricing policy.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Service Pricing"
        sub="Configure server-side quote pricing and Boxo service markup. Bus tickets retain their separate fixed 200 XAF fee."
      />

      {error && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">{notice}</p>}

      <section className="rounded-2xl border p-5">
        <h2 className="font-semibold">General Platform Fee</h2>
        <p className="mt-1 text-sm text-muted-foreground">Used by server-priced quote flows. Boxo wallet settlement applies this policy now; other payment rails must be verified before activation. Bus tickets are excluded.</p>
        <div className="mt-4 flex max-w-xs items-center gap-3">
          <Input
            aria-label="Platform Fee percentage"
            type="number"
            min="0"
            max="100"
            step="0.1"
            disabled={!canManage || loading || saving}
            value={String(policy.platformFeePercent)}
            onChange={(e) => setPolicy((p) => ({ ...p, platformFeePercent: Number(e.target.value) }))}
          />
          <span className="font-bold">%</span>
        </div>
      </section>

      <section className="rounded-2xl border p-5">
        <div>
          <h2 className="font-semibold">Boxo service markup</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each Boxo order adds this service markup plus the general Platform Fee. Combined fees are guarded to 3–5%.</p>
        </div>
        <div className="mt-4 divide-y">
          {CATEGORIES.map(({ key, label }) => (
            <div key={key} className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-[1fr_120px_140px] sm:items-center">
              <div>
                <p className="font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">Combined customer charge: {combinedRate(key).toFixed(2)}%</p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  aria-label={`${label} markup percentage`}
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  disabled={!canManage || loading || saving}
                  value={String(policy.boxoMarkupPercent[key])}
                  onChange={(e) => setPolicy((p) => ({
                    ...p,
                    boxoMarkupPercent: { ...p.boxoMarkupPercent, [key]: Number(e.target.value) },
                  }))}
                />
                <span className="font-bold">%</span>
              </div>
              <p className="text-xs text-muted-foreground">Platform {policy.platformFeePercent}% + markup {policy.boxoMarkupPercent[key]}%</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border p-5">
        <div>
          <h2 className="font-semibold">Partner / Agency Commission</h2>
          <p className="mt-1 text-sm text-muted-foreground">Platform commission taken from partner/agency gross earnings (rides, parcels, bus, handyman, nanny).</p>
        </div>
        <div className="mt-4 flex max-w-xs items-center gap-3">
          <Input
            aria-label="Partner commission percentage"
            type="number"
            min="0"
            max="100"
            step="0.1"
            disabled={!canManage || loading || saving}
            value={String(policy.partnerCommissionPercent)}
            onChange={(e) => setPolicy((p) => ({ ...p, partnerCommissionPercent: Number(e.target.value) }))}
          />
          <span className="font-bold">%</span>
        </div>
      </section>

      <section className="rounded-2xl border p-5">
        <div>
          <h2 className="font-semibold">Bus Booking Fee</h2>
          <p className="mt-1 text-sm text-muted-foreground">Fixed customer fee per bus ticket seat, paid on top of the agency fare. Agencies receive 100% of the ticket fare.</p>
        </div>
        <div className="mt-4 flex max-w-xs items-center gap-3">
          <Input
            aria-label="Bus booking fee (XAF)"
            type="number"
            min="0"
            step="1"
            disabled={!canManage || loading || saving}
            value={String(policy.busBookingFeeMinor)}
            onChange={(e) => setPolicy((p) => ({ ...p, busBookingFeeMinor: Math.floor(Number(e.target.value)) }))}
          />
          <span className="font-bold">XAF</span>
        </div>
      </section>

      <section className="rounded-2xl border p-5">
        <div>
          <h2 className="font-semibold">Withdrawal Fee</h2>
          <p className="mt-1 text-sm text-muted-foreground">Fee charged on wallet withdrawals. Free (0 XAF) for KYC-approved users.</p>
        </div>
        <div className="mt-4 flex max-w-xs items-center gap-3">
          <Input
            aria-label="Withdrawal fee (XAF)"
            type="number"
            min="0"
            step="1"
            disabled={!canManage || loading || saving}
            value={String(policy.withdrawalFeeMinor)}
            onChange={(e) => setPolicy((p) => ({ ...p, withdrawalFeeMinor: Math.floor(Number(e.target.value)) }))}
          />
          <span className="font-bold">XAF</span>
        </div>
      </section>

      <section className="rounded-2xl border p-5">
        <div>
          <h2 className="font-semibold">FX Spread &amp; Volatility Buffer</h2>
          <p className="mt-1 text-sm text-muted-foreground">Buy/sell spread and volatility buffer for cross-currency wallet conversions, cross-border transfers, and USD/EUR gift card redemptions. Local XAF payments and Boxo standard prices are exempt.</p>
          <Link href="/admin/fintech/fees" className="mt-3 inline-block font-semibold hover:underline">
            Configure FX Margins →
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border p-5">
        <h2 className="font-semibold">Price example</h2>
        <p className="mt-1 text-sm text-muted-foreground">At the default 2% + 2% rate, a 10,000 XAF Boxo order costs the customer 10,400 XAF.</p>
        <div className="mt-3 grid max-w-md grid-cols-2 gap-2 text-sm">
          <span className="text-muted-foreground">Original Boxo amount</span><strong>10,000 XAF</strong>
          <span className="text-muted-foreground">Service markup (2%)</span><strong>200 XAF</strong>
          <span className="text-muted-foreground">Platform Fee (2%)</span><strong>200 XAF</strong>
          <span className="font-semibold">Customer total</span><strong>10,400 XAF</strong>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {canManage ? (
          <MotionButton variant="primary" onClick={save} disabled={loading || saving || !!invalidCategory}>
            {saving ? 'Saving…' : 'Save Pricing Policy'}
          </MotionButton>
        ) : (
          <p className="self-center text-sm text-muted-foreground">View-only access. A super-admin must grant the fees.manage permission to edit this policy.</p>
        )}
        <MotionButton variant="outline" onClick={load} disabled={loading || saving}>
          Reload
        </MotionButton>
      </div>
      {loading && <p className="text-sm text-muted-foreground">Loading current pricing policy…</p>}
    </div>
  );
}
