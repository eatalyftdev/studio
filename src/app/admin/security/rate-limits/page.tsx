'use client';

/**
 * /admin/security/rate-limits — throttle rules console.
 *
 * Rules are stored in `rate_limit_rules` today; the in-memory `serverRateLimit`
 * enforces per-route defaults. Wiring stored rules into the middleware is the
 * documented follow-up — this page owns the rulebook meanwhile.
 */
import { RegistryPage } from '@/components/admin/registry-page';
import { useAdminText } from '@/components/admin/admin-ui';

export default function RateLimitsPage() {
  const T = useAdminText();
  return (
    <RegistryPage
      domain="rate-limits"
      title={T('adm_ratelimits_t', 'Rate-Limit Settings')}
      sub={T('adm_ratelimits_s', 'Per-route throttle rulebook. Stored rules apply on the next enforcement rollout — current traffic uses built-in defaults.')}
      fields={[
        { key: 'route', label: 'Route prefix', placeholder: '/api/fx/quote', required: true },
        { key: 'max', label: 'Max requests', type: 'number', placeholder: '30', required: true },
        { key: 'windowMs', label: 'Window (ms)', type: 'number', placeholder: '60000', required: true },
        { key: 'note', label: 'Note', placeholder: 'Tighten during promos' },
      ]}
      columns={[
        { key: 'route', header: 'Route', render: (r) => <span className="font-mono font-semibold">{String(r.route ?? '')}</span> },
        { key: 'max', header: 'Max', render: (r) => <span>{String(r.max ?? '')}</span> },
        { key: 'windowMs', header: 'Window', render: (r) => <span className="text-muted-foreground">{String(r.windowMs ?? '')} ms</span> },
        { key: 'note', header: 'Note', render: (r) => <span className="text-muted-foreground">{String(r.note ?? '—')}</span> },
      ]}
      searchKeys={['route', 'note']}
      emptyHint={T('adm_ratelimits_empty', 'No custom rules. Built-in per-route defaults from src/lib/api-auth.ts apply.')}
    />
  );
}
