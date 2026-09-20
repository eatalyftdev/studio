'use client';

/** /admin/system/languages — EN/FR key coverage audit (read-only). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, useAdminText } from '@/components/admin/admin-ui';

interface Row {
  id: string;
  key: string;
  missingIn: string;
}

export default function LanguagesPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [totals, setTotals] = React.useState<{ en: number; fr: number } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ enTotal: number; frTotal: number; missingInFr: string[]; missingInEn: string[] }>(
        '/api/admin/system/languages',
      );
      setTotals({ en: j.enTotal, fr: j.frTotal });
      setRows([
        ...j.missingInFr.map((key) => ({ id: `fr:${key}`, key, missingIn: 'FR' })),
        ...j.missingInEn.map((key) => ({ id: `en:${key}`, key, missingIn: 'EN' })),
      ]);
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
      <AdminPageHeader
        title={T('adm_languages_t', 'Languages')}
        sub={totals ? `EN: ${totals.en} keys · FR: ${totals.fr} keys. ${T('adm_languages_s', 'EN/FR coverage audit. Translators edit src/locales/*.json.')}` : T('adm_languages_s', 'EN/FR coverage audit. Translators edit src/locales/*.json.')}
      />
      <AdminTable<Row>
        columns={[
          { key: 'key', header: 'Key', render: (r) => <span className="font-mono text-xs font-semibold">{r.key}</span> },
          { key: 'missingIn', header: 'Missing in', render: (r) => <span className="font-bold text-warning">{r.missingIn}</span> },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['key']}
        emptyHint={T('adm_languages_empty', 'Full parity — every key exists in both languages.')}
      />
    </div>
  );
}
