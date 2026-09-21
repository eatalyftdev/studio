'use client';

/** /admin/locations — enable/disable + create countries/cities/neighborhoods. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

type Domain = 'countries' | 'cities' | 'neighborhoods';

interface Row {
  id: string;
  [k: string]: unknown;
}

export default function LocationsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [domain, setDomain] = React.useState<Domain>('countries');
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ code: '', name: '', currency: 'XAF', country: 'CM', city: '', lat: '', lng: '' });

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>(`/api/admin/locations?domain=${domain}&limit=200`);
      setRows(j.items.map((r, i) => ({ ...r, id: String(r.id ?? r.code ?? `#${i}`) })));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, domain]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const toggle = async (row: Row, on: boolean) => {
    setNotice(null);
    try {
      const body: Record<string, unknown> =
        domain === 'countries'
          ? { domain, action: 'toggle', code: row.code, is_enabled: on }
          : { domain, action: 'toggle', id: row.id, is_enabled: on };
      await call('/api/admin/locations', { method: 'POST', body: JSON.stringify(body) });
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const create = async () => {
    setNotice(null);
    try {
      const body: Record<string, unknown> =
        domain === 'countries'
          ? { domain, action: 'create', code: form.code.toUpperCase(), name: form.name, currency_code: form.currency.toUpperCase() }
          : domain === 'cities'
            ? { domain, action: 'create', country_code: form.country.toUpperCase(), name: form.name, lat: form.lat ? Number(form.lat) : undefined, lng: form.lng ? Number(form.lng) : undefined }
            : { domain, action: 'create', city_id: form.city, name: form.name };
      await call('/api/admin/locations', { method: 'POST', body: JSON.stringify(body) });
      setNotice('Saved.');
      setForm({ code: '', name: '', currency: 'XAF', country: 'CM', city: '', lat: '', lng: '' });
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const nameOf = (r: Row) => String(r.name ?? r.code ?? r.id);

  return (
    <div>
      <AdminPageHeader
        title="Locations"
        sub="Countries, cities and neighborhoods for the location-scoped marketplace. Disabling hides them from pickers and blocks new listings there."
        actions={
          <select value={domain} onChange={(e) => setDomain(e.target.value as Domain)} aria-label="Domain" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="countries">Countries</option>
            <option value="cities">Cities</option>
            <option value="neighborhoods">Neighborhoods</option>
          </select>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <div className="mb-4 flex flex-wrap gap-2 rounded-2xl border border-border p-4">
        {domain === 'countries' && (
          <>
            <Input aria-label="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="CC" maxLength={2} className="h-11 w-24 rounded-xl" />
            <Input aria-label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className="h-11 flex-1 rounded-xl" />
            <Input aria-label="Currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} maxLength={3} className="h-11 w-24 rounded-xl" />
          </>
        )}
        {domain === 'cities' && (
          <>
            <Input aria-label="Country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} maxLength={2} className="h-11 w-24 rounded-xl" />
            <Input aria-label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className="h-11 flex-1 rounded-xl" />
            <Input aria-label="Lat" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} placeholder="lat" className="h-11 w-28 rounded-xl" />
            <Input aria-label="Lng" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} placeholder="lng" className="h-11 w-28 rounded-xl" />
          </>
        )}
        {domain === 'neighborhoods' && (
          <>
            <Input aria-label="City UUID" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City UUID" className="h-11 flex-1 rounded-xl" />
            <Input aria-label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className="h-11 flex-1 rounded-xl" />
          </>
        )}
        <MotionButton variant="primary" size="sm" onClick={create}>Add</MotionButton>
      </div>
      <AdminTable<Row>
        columns={[
          { key: 'name', header: domain === 'countries' ? 'Code / Name' : 'Name', render: (r) => <span className="font-semibold">{domain === 'countries' ? `${r.code} · ${r.name}` : nameOf(r)}</span> },
          { key: 'is_enabled', header: 'State', render: (r) => <StatusBadge status={r.is_enabled ? 'enabled' : 'disabled'} /> },
          {
            key: '__toggle', header: '', render: (r) => (
              <button
                type="button"
                onClick={() => toggle(r, !r.is_enabled)}
                className="rounded-lg px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft"
              >
                {r.is_enabled ? 'Disable' : 'Enable'}
              </button>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['name', 'code']}
        emptyHint="Nothing here. Seed rows exist after the locations migration."
      />
    </div>
  );
}
