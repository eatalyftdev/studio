'use client';

/** /admin/payments/providers — provider priority, health, failover config. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { RegistryPage } from '@/components/admin/registry-page';

interface Health {
  status?: string;
  latencyMs?: number;
  [k: string]: unknown;
}

function ProvidersHealth() {
  const { call } = useAdminApi();
  const [health, setHealth] = React.useState<Health | null>(null);
  React.useEffect(() => {
    fetch('/api/health/payments', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setHealth(j))
      .catch(() => {});
  }, [call]);
  if (!health) return null;
  return (
    <p className="mb-3 text-sm text-muted-foreground">
      Gateway health: <StatusBadge status={String(health.status ?? 'unknown')} />
      {typeof health.latencyMs === 'number' && <span> · {health.latencyMs} ms</span>}
    </p>
  );
}

export default function PaymentProvidersPage() {
  const T = useAdminText();
  return (
    <div>
      <ProvidersHealth />
      <RegistryPage
        domain="payment-providers"
        title={T('adm_providers_t', 'Payment Providers')}
        sub={T('adm_providers_s', 'Priority order, health expectations and failover targets. Lower priority number = tried first.')}
        fields={[
          { key: 'name', label: 'Name', placeholder: 'MeSomb', required: true },
          { key: 'priority', label: 'Priority', type: 'number', placeholder: '1', required: true },
          { key: 'status', label: 'Status', type: 'select', options: ['active', 'standby', 'disabled'], required: true },
          { key: 'failoverTo', label: 'Failover to', placeholder: 'manual-review' },
          { key: 'note', label: 'Note', placeholder: 'MTN + Orange via microservice' },
        ]}
        columns={[
          { key: 'priority', header: 'Prio', render: (r) => <span className="font-bold">{String(r.priority ?? '—')}</span> },
          { key: 'name', header: 'Provider', render: (r) => <span className="font-semibold">{String(r.name ?? '')}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status ?? '')} /> },
          { key: 'failoverTo', header: 'Failover', render: (r) => <span className="text-muted-foreground">{String(r.failoverTo ?? '—')}</span> },
        ]}
        searchKeys={['name', 'status', 'note']}
        emptyHint={T('adm_providers_empty', 'No providers registered. Add MeSomb (priority 1) to start.')}
      />
    </div>
  );
}
