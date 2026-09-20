'use client';

/** /admin/currencies/countries — Country-Currency Map editor. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface MapRow {
  id: string;
  country_code: string;
  country_name: string;
  default_currency: string;
  is_supported: boolean;
}

export default function CountriesPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<MapRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ countryCode: '', countryName: '', defaultCurrency: '', isSupported: false });
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: MapRow[] }>('/api/admin/fx/countries');
      setRows(j.items.map((r) => ({ ...r, id: r.country_code })));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader title={T('adm_countries_t', 'Country-Currency Map')} sub={T('adm_countries_s', "Geo-detect defaults. Only the home market is 'supported' for settlement.")} />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-border p-4 md:grid-cols-5">
        <Input aria-label={T('adm_f_country', 'Country code')} value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value })} placeholder="CM" maxLength={2} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_country_name', 'Country name')} value={form.countryName} onChange={(e) => setForm({ ...form, countryName: e.target.value })} placeholder={T('adm_f_country_name', 'Country name')} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_currency', 'Currency')} value={form.defaultCurrency} onChange={(e) => setForm({ ...form, defaultCurrency: e.target.value })} placeholder="XAF" maxLength={3} className="h-11 rounded-xl" />
        <label className="flex h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isSupported} onChange={(e) => setForm({ ...form, isSupported: e.target.checked })} className="size-4" />
          {T('adm_supported', 'Supported')}
        </label>
        <MotionButton
          variant="primary"
          onClick={async () => {
            setNotice(null);
            try {
              await call('/api/admin/fx/countries', { method: 'POST', body: JSON.stringify(form) });
              setNotice(`Map saved for ${form.countryCode.toUpperCase()}.`);
              setForm({ countryCode: '', countryName: '', defaultCurrency: '', isSupported: false });
              await load();
            } catch (e) {
              setNotice(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          {T('admin_save_changes', 'Save changes')}
        </MotionButton>
      </div>
      <AdminTable<MapRow>
        columns={[
          { key: 'country_code', header: 'CC', render: (r) => <span className="font-bold">{r.country_code}</span> },
          { key: 'country_name', header: 'Country', render: (r) => <span>{r.country_name}</span> },
          { key: 'default_currency', header: 'Currency', render: (r) => <span className="font-semibold">{r.default_currency}</span> },
          { key: 'is_supported', header: 'Supported', render: (r) => <StatusBadge status={r.is_supported ? 'supported' : 'pricing only'} /> },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['country_code', 'country_name', 'default_currency']}
        emptyHint={T('adm_countries_empty', 'Map is empty — detection falls back to the static list.')}
      />
    </div>
  );
}
