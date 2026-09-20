'use client';

/** /admin/payments/routing — routing rules (amount/service/currency → provider). */
import { RegistryPage } from '@/components/admin/registry-page';
import { useAdminText } from '@/components/admin/admin-ui';

export default function RoutingRulesPage() {
  const T = useAdminText();
  return (
    <RegistryPage
      domain="payment-routing"
      title={T('adm_routing_t', 'Routing Rules')}
      sub={T('adm_routing_s', 'First matching rule (lowest priority number) picks the provider for a payment.')}
      fields={[
        { key: 'name', label: 'Rule name', placeholder: 'XAF mobile money', required: true },
        { key: 'priority', label: 'Priority', type: 'number', placeholder: '1', required: true },
        { key: 'match', label: 'Match (JSON)', placeholder: '{"currency":"XAF","maxMinor":500000}' },
        { key: 'provider', label: 'Provider', placeholder: 'mesomb', required: true },
        { key: 'enabled', label: 'Enabled', type: 'select', options: ['true', 'false'] },
      ]}
      columns={[
        { key: 'priority', header: 'Prio', render: (r) => <span className="font-bold">{String(r.priority ?? '—')}</span> },
        { key: 'name', header: 'Rule', render: (r) => <span className="font-semibold">{String(r.name ?? '')}</span> },
        { key: 'match', header: 'Match', render: (r) => <span className="max-w-xs truncate font-mono text-xs text-muted-foreground">{String(r.match ?? '—')}</span> },
        { key: 'provider', header: 'Provider', render: (r) => <span>{String(r.provider ?? '')}</span> },
        { key: 'enabled', header: 'On', render: (r) => <span>{String(r.enabled ?? 'true')}</span> },
      ]}
      searchKeys={['name', 'provider', 'match']}
      emptyHint={T('adm_routing_empty', 'No routing rules. Payments fall back to the default provider seam.')}
    />
  );
}
