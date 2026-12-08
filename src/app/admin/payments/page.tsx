'use client';

/**
 * /admin/payments — consolidated payment and pricing console.
 * Maviance is the planned mobile-money/VAS provider. Legacy gateway routing
 * pages are intentionally not exposed while their server endpoints are absent.
 */
import * as React from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useRequireRole } from '@/hooks/use-require-role';
import { AdminPageHeader, useAdminText } from '@/components/admin/admin-ui';
import MaviancePage from './maviance/page';
import ServicePricingPage from './pricing/page';
import CardsPage from './cards/page';
import FeesTab from './fees-tab';

const TABS = [
  { id: 'maviance', label: 'Maviance' },
  { id: 'pricing', label: 'Service Pricing' },
  { id: 'cards', label: 'Card Acceptance' },
  { id: 'fees', label: 'Fees / Settings' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function isTab(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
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
  const [tab, setTab] = React.useState<TabId>(isTab(initial) ? initial : 'maviance');

  const select = (id: TabId) => {
    setTab(id);
    router.replace(`${pathname}?tab=${id}`, { scroll: false });
  };

  if (isChecking) return <p className="text-sm text-muted-foreground">Checking access…</p>;

  return (
    <div>
      <AdminPageHeader
        title={T('adm_payments_t', 'Payments')}
        sub="Maviance service discovery, customer pricing, and card-acquirer readiness. Legacy gateway controls remain hidden until their server integrations are verified."
      />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Payments sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => select(item.id)}
            className={
              tab === item.id
                ? 'rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-fg'
                : 'rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted'
            }
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'maviance' && <MaviancePage />}
        {tab === 'pricing' && <ServicePricingPage />}
        {tab === 'cards' && <CardsPage />}
        {tab === 'fees' && <FeesTab />}
      </div>
    </div>
  );
}
