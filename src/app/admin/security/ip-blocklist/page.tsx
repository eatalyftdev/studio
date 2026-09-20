'use client';

/** /admin/security/ip-blocklist — IP allow/block rules (audit-logged CRUD). */
import { RegistryPage } from '@/components/admin/registry-page';
import { StatusBadge, useAdminText } from '@/components/admin/admin-ui';

export default function IpBlocklistPage() {
  const T = useAdminText();
  return (
    <RegistryPage
      domain="ip-blocklist"
      title={T('adm_ipblock_t', 'IP Blocklist')}
      sub={T('adm_ipblock_s', 'Block or allowlist IPs and CIDR ranges. Most-recent match wins at the edge.')}
      fields={[
        { key: 'value', label: 'IP or CIDR', placeholder: '197.155.20.0/24', required: true },
        { key: 'action', label: 'Action', type: 'select', options: ['block', 'allow'], required: true },
        { key: 'reason', label: 'Reason', placeholder: 'Credential-stuffing wave' },
      ]}
      columns={[
        { key: 'value', header: 'IP / CIDR', render: (r) => <span className="font-mono font-semibold">{String(r.value ?? '')}</span> },
        { key: 'action', header: 'Action', render: (r) => <StatusBadge status={String(r.action ?? '')} /> },
        { key: 'reason', header: 'Reason', render: (r) => <span className="text-muted-foreground">{String(r.reason ?? '—')}</span> },
      ]}
      searchKeys={['value', 'reason']}
      emptyHint={T('adm_ipblock_empty', 'No rules yet. Blocked ranges are rejected before auth; allowlisted entries bypass throttles.')}
    />
  );
}
