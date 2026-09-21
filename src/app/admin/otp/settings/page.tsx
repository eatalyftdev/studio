'use client';

/** /admin/otp/settings — every knob, audited writes. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

const NUM_FIELDS: Array<{ key: string; label: string; min: number; max: number }> = [
  { key: 'length', label: 'Code digits (4–8)', min: 4, max: 8 },
  { key: 'expiryMinutes', label: 'Expiry (minutes)', min: 1, max: 30 },
  { key: 'resendCooldownSec', label: 'Resend cooldown (sec)', min: 10, max: 600 },
  { key: 'maxAttempts', label: 'Max wrong entries', min: 1, max: 10 },
  { key: 'maxSends10m', label: 'Sends / phone / 10 min', min: 1, max: 20 },
  { key: 'maxDeviceSends10m', label: 'Sends / device / 10 min', min: 1, max: 50 },
  { key: 'dailySpendCap', label: 'Daily send cap', min: 1, max: 100000 },
  { key: 'costPerSend', label: 'Unit cost USD (estimates)', min: 0, max: 10 },
];

const TEXT_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'templateEn', label: 'Template EN' },
  { key: 'templateFr', label: 'Template FR' },
];

export default function OtpSettingsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [form, setForm] = React.useState<Record<string, string>>({});
  const [loaded, setLoaded] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    call<{ knobs: Record<string, unknown> }>('/api/admin/otp/settings')
      .then((j) => {
        const f: Record<string, string> = {};
        for (const [k, v] of Object.entries(j.knobs)) {
          f[k] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
        }
        setForm(f);
      })
      .catch((e) => setNotice(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoaded(true));
  }, [call]);

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const knobs: Record<string, unknown> = {};
      for (const f of NUM_FIELDS) {
        if (form[f.key] !== undefined && form[f.key] !== '') knobs[f.key] = Number(form[f.key]);
      }
      for (const f of TEXT_FIELDS) {
        if (form[f.key] !== undefined && form[f.key] !== '') knobs[f.key] = form[f.key];
      }
      for (const [k, parser] of [
        ['blockHours', (v: string) => v.split(',').map(Number).filter((n) => Number.isFinite(n))],
        ['allowedCountries', (v: string) => v.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)],
        ['channelPriority', (v: string) => v.split(',').map((s) => s.trim()).filter((s) => ['whatsapp', 'sms', 'email'].includes(s))],
        ['disposablePrefixes', (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean)],
        ['whitelistPhones', (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean)],
      ] as const) {
        if (form[k] !== undefined) knobs[k] = parser(form[k]);
      }
      if (form.requireIntegrity !== undefined) knobs.requireIntegrity = form.requireIntegrity === 'true';
      await call('/api/admin/otp/settings', { method: 'POST', body: JSON.stringify({ knobs }) });
      setNotice('Saved — knobs apply within a minute (audit-logged).');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return <div className="h-64 animate-pulse rounded-2xl bg-muted" aria-busy="true" aria-label="Loading" />;
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader title="OTP Settings" sub="Limits, templates, channels, countries, whitelist. Writes apply within ~60s." />
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <div className="grid gap-3 rounded-2xl border border-border p-5 sm:grid-cols-2 lg:grid-cols-3">
        {NUM_FIELDS.map((f) => (
          <label key={f.key} className="grid gap-1 text-sm">
            <span className="font-semibold">{f.label}</span>
            <Input type="number" value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} className="h-11 rounded-xl" />
          </label>
        ))}
        {TEXT_FIELDS.map((f) => (
          <label key={f.key} className="grid gap-1 text-sm">
            <span className="font-semibold">{f.label}</span>
            <Input value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} className="h-11 rounded-xl" />
          </label>
        ))}
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Block ladder (hours, comma list)</span>
          <Input value={form.blockHours ?? ''} onChange={(e) => setForm({ ...form, blockHours: e.target.value })} placeholder="1, 6, 24" className="h-11 rounded-xl" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Allowed countries (comma CC)</span>
          <Input value={form.allowedCountries ?? ''} onChange={(e) => setForm({ ...form, allowedCountries: e.target.value })} className="h-11 rounded-xl" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Channel priority (comma)</span>
          <Input value={form.channelPriority ?? ''} onChange={(e) => setForm({ ...form, channelPriority: e.target.value })} placeholder="whatsapp, sms, email" className="h-11 rounded-xl" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Disposable prefixes (comma)</span>
          <Input value={form.disposablePrefixes ?? ''} onChange={(e) => setForm({ ...form, disposablePrefixes: e.target.value })} className="h-11 rounded-xl" />
        </label>
        <label className="grid gap-1 text-sm sm:col-span-2">
          <span className="font-semibold">Whitelist phones, E.164 digits (comma — skips per-phone flood blocks)</span>
          <Input value={form.whitelistPhones ?? ''} onChange={(e) => setForm({ ...form, whitelistPhones: e.target.value })} className="h-11 rounded-xl" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Require device integrity (mobile)</span>
          <select value={form.requireIntegrity ?? 'false'} onChange={(e) => setForm({ ...form, requireIntegrity: e.target.value })}
            className="h-11 rounded-xl border border-border bg-background px-3">
            <option value="false">Off</option>
            <option value="true">On</option>
          </select>
        </label>
      </div>
      <MotionButton variant="primary" loading={saving} onClick={save}>Save settings</MotionButton>
    </div>
  );
}
