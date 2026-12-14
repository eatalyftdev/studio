'use client';

/**
 * /admin/payments/cards — Card acceptance readiness.
 *
 * No issuer is wired today: this page shows the honest state plus the
 * provider registry filtered to card-capable entries, so the moment an
 * issuer lands the config already has a home.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';

interface Row {
  id: string;
  [k: string]: unknown;
}

export default function CardsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    call<{ items: Row[] }>('/api/admin/registry/payment-providers?limit=100')
      .then((j) => setRows(
        j.items.filter((r) => String(r.cards ?? r.cardIssuing ?? '').toLowerCase().includes('true') || String(r.name ?? '').toLowerCase().includes('card')),
      ))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [call]);

  return (
    <div>
      <AdminPageHeader
        title={T('adm_cards_t', 'Card Acceptance')}
        sub={T('adm_cards_s', 'No card acquirer is connected. Card acceptance is separate from issuing physical or virtual cards.')}
      />
      <div className="mb-4 rounded-2xl border border-warning/30 bg-warning-soft/40 p-4 text-sm">
        <StatusBadge status="not connected" />
        <p className="mt-2 text-muted-foreground">
          No card-acquiring API or verified payment callback is wired. Configure an approved acquirer under{' '}
          <Link href="/admin/payments?tab=providers" className="font-semibold text-brand hover:underline">Payment Providers</Link>{' '}
          (add a card-acceptance capability flag) and it will appear below.
        </p>
      </div>
      <AdminTable<Row>
        columns={[
          { key: 'name', header: 'Provider', render: (r) => <span className="font-semibold">{String(r.name ?? '')}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status ?? '')} /> },
        ]}
        rows={rows}
        loading={loading}
        searchKeys={['name']}
        emptyHint={T('adm_cards_empty', 'No card-acquiring providers registered.')}
      />
    </div>
  );
}
