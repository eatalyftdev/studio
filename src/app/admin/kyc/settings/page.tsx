'use client';

/**
 * /admin/kyc/settings — tiers, limits, retention, attempts, cooldown.
 * Workflow IDs and API keys live in Third-Party Configuration (vault),
 * linked below — never edited here.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface LimitRow {
  id: string;
  tier: number;
  currency_code: string;
  service: string;
  daily_max_minor: number | null;
  monthly_max_minor: number | null;
  max_single_minor: number | null;
}

export default function KycSettingsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [knobs, setKnobs] = React.useState({ maxAttempts: '3', cooldownHours: '24', retentionDays: '365' });
  const [rows, setRows] = React.useState<LimitRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [newRow, setNewRow] = React.useState({ tier: '1', currency: 'XAF', service: '*', daily: '', monthly: '', single: '' });

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ knobs: Record<string, unknown>; limits: LimitRow[] }>('/api/admin/kyc/settings');
      setKnobs({
        maxAttempts: String(j.knobs.kyc_max_attempts ?? '3'),
        cooldownHours: String(j.knobs.kyc_cooldown_hours ?? '24'),
        retentionDays: String(j.knobs.kyc_retention_days ?? '365'),
      });
      setRows(j.limits.map((l, i) => ({ ...l, id: `${l.tier}:${l.currency_code}:${l.service}#${i}` })));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const saveKnobs = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await call('/api/admin/kyc/settings', {
        method: 'POST',
        body: JSON.stringify({
          knobs: {
            maxAttempts: Number(knobs.maxAttempts),
            cooldownHours: Number(knobs.cooldownHours),
            retentionDays: Number(knobs.retentionDays),
          },
        }),
      });
      setNotice('Knobs saved (audit-logged).');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const saveRow = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await call('/api/admin/kyc/settings', {
        method: 'POST',
        body: JSON.stringify({
          limits: [{
            tier: Number(newRow.tier),
            currency: newRow.currency.toUpperCase(),
            service: newRow.service.trim() || '*',
            dailyMax: newRow.daily ? Number(newRow.daily) : null,
            monthlyMax: newRow.monthly ? Number(newRow.monthly) : null,
            singleMax: newRow.single ? Number(newRow.single) : null,
          }],
        }),
      });
      setNotice('Limit row saved.');
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="KYC Settings"
        sub="Attempts, cooldown, retention and per-tier limits. Provider keys live in Third-Party Configuration."
        actions={
          <Link href="/admin/settings/integrations" className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted/60">
            Third-Party Configuration →
          </Link>
        }
      />
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <div className="rounded-2xl border border-border p-5">
        <h2 className="mb-3 text-base font-bold">Attempts & retention</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <label className="grid gap-1 text-sm"><span className="font-semibold">Max attempts</span>
            <Input type="number" min={1} max={10} value={knobs.maxAttempts} onChange={(e) => setKnobs({ ...knobs, maxAttempts: e.target.value })} className="h-11 rounded-xl" /></label>
          <label className="grid gap-1 text-sm"><span className="font-semibold">Cooldown (hours)</span>
            <Input type="number" min={1} max={720} value={knobs.cooldownHours} onChange={(e) => setKnobs({ ...knobs, cooldownHours: e.target.value })} className="h-11 rounded-xl" /></label>
          <label className="grid gap-1 text-sm"><span className="font-semibold">Retention (days)</span>
            <Input type="number" min={30} max={3650} value={knobs.retentionDays} onChange={(e) => setKnobs({ ...knobs, retentionDays: e.target.value })} className="h-11 rounded-xl" /></label>
          <div className="flex items-end">
            <MotionButton variant="primary" loading={saving} onClick={saveKnobs} className="w-full">Save knobs</MotionButton>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border p-5">
        <h2 className="mb-3 text-base font-bold">Tier limits (minor units)</h2>
        <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-7">
          <select value={newRow.tier} onChange={(e) => setNewRow({ ...newRow, tier: e.target.value })} aria-label="Tier" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="0">Tier 0</option><option value="1">Tier 1</option><option value="2">Tier 2</option>
          </select>
          <Input aria-label="Currency" value={newRow.currency} onChange={(e) => setNewRow({ ...newRow, currency: e.target.value })} maxLength={3} className="h-11 rounded-xl" />
          <Input aria-label="Service (* = all)" value={newRow.service} onChange={(e) => setNewRow({ ...newRow, service: e.target.value })} placeholder="* = all" className="h-11 rounded-xl" />
          <Input aria-label="Daily max" type="number" min={0} value={newRow.daily} onChange={(e) => setNewRow({ ...newRow, daily: e.target.value })} placeholder="Daily" className="h-11 rounded-xl" />
          <Input aria-label="Monthly max" type="number" min={0} value={newRow.monthly} onChange={(e) => setNewRow({ ...newRow, monthly: e.target.value })} placeholder="Monthly" className="h-11 rounded-xl" />
          <Input aria-label="Single max" type="number" min={0} value={newRow.single} onChange={(e) => setNewRow({ ...newRow, single: e.target.value })} placeholder="Single" className="h-11 rounded-xl" />
          <MotionButton variant="outline" loading={saving} onClick={saveRow}>Save row</MotionButton>
        </div>
        <AdminTable<LimitRow>
          columns={[
            { key: 'tier', header: 'Tier', render: (r) => <span className="font-bold">T{r.tier}</span> },
            { key: 'currency_code', header: 'CCY', render: (r) => <span>{r.currency_code}</span> },
            { key: 'service', header: 'Service', render: (r) => <span className="font-mono text-xs">{r.service}</span> },
            { key: 'daily_max_minor', header: 'Daily', render: (r) => <span>{r.daily_max_minor ?? '∞'}</span> },
            { key: 'monthly_max_minor', header: 'Monthly', render: (r) => <span>{r.monthly_max_minor ?? '∞'}</span> },
            { key: 'max_single_minor', header: 'Single', render: (r) => <span>{r.max_single_minor ?? '∞'}</span> },
          ]}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={load}
          searchKeys={['service', 'currency_code']}
          emptyHint="No limit rows — gating falls back to tier minimums only."
        />
      </div>
    </div>
  );
}
