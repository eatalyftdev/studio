'use client';

/**
 * /admin/payments — ONE payment-gateways console (UI consolidation).
 *
 * Tabs (deep-linkable via ?tab=): providers · routing · webhooks ·
 * attempts · cards · fees. Each tab renders the pre-existing page component
 * verbatim — no payment/ledger logic changed, only the route shell.
 * Key PRESENCE only; admin-only via useRequireRole; RBAC unchanged.
 */
import * as React from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useRequireRole } from '@/hooks/use-require-role';
import { AdminPageHeader, useAdminText } from '@/components/admin/admin-ui';
import ProvidersPage from './providers/page';
import RoutingPage from './routing/page';
import WebhooksPage from './webhooks/page';
import CardsPage from './cards/page';
import FeesTab from './fees-tab';
import ProvidersAttemptsOnly from './attempts-panel';

const TABS = [
  { id: 'providers', label: 'Providers' },
  { id: 'routing', label: 'Routing' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'attempts', label: 'Attempts' },
  { id: 'cards', label: 'Cards' },
  { id: 'fees', label: 'Fees / Settings' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function isTab(v: string | null): v is TabId {
  return TABS.some((t) => t.id === v);
}

export default function PaymentsConsolePage() {
  return (
    <React.Suspense fallback={<p className="text-sm text-muted-foreground">Loading payments…</p>}>
      <PaymentsTabs />
    </React.Suspense>
  );
}

function PaymentsTabs() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const T = useAdminText();
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const initial = search.get('tab');
  const [tab, setTab] = React.useState<TabId>(isTab(initial) ? initial : 'providers');

  const select = (id: TabId) => {
    setTab(id);
    router.replace(`${pathname}?tab=${id}`, { scroll: false });
  };

  if (isChecking) return <p className="text-sm text-muted-foreground">Checking access…</p>;

  return (
    <div>
      <AdminPageHeader
        title={T('adm_payments_t', 'Payments')}
        sub={T('adm_payments_s', 'Gateway configuration: Notch Pay primary → MeSomb fallback. Secret values are never displayed.')}
      />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Payments sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => select(t.id)}
            className={
              tab === t.id
                ? 'rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-fg'
                : 'rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted'
            }
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'providers' && <ProvidersPage />}
        {tab === 'routing' && <RoutingPage />}
        {tab === 'webhooks' && <WebhooksPage />}
        {tab === 'attempts' && <ProvidersAttemptsOnly />}
        {tab === 'cards' && <CardsPage />}
        {tab === 'fees' && <FeesTab />}
      </div>
    </div>
  );
}
