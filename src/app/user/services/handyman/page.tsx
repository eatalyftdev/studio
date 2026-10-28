'use client';

import Link from 'next/link';
import { useUser } from '@/firebase';
import { useTranslation } from '@/lib/i18n';
import LoadingSpinner from '@/components/loading-spinner';
import { DashboardShell } from '@/components/dashboard/shell';
import { ServiceOrderForm } from '@/components/orders/service-order-form';
import { getServiceBySlug } from '@/lib/services-config';

export default function HandymanOrderPage() {
  const { user, isUserLoading } = useUser();
  const { language } = useTranslation();
  const svc = getServiceBySlug('handyman');
  if (isUserLoading || !user) return <LoadingSpinner />;

  return (
    <DashboardShell>
      <div className="mx-auto w-full max-w-2xl px-4 pt-4 sm:px-6">
        <div className="flex items-center justify-between space-y-2 sm:space-y-0 sm:flex-row">
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">
              {language === 'fr' ? svc?.nameFr ?? 'Bricolage' : svc?.name ?? 'Handyman'}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Order a verified professional. Price is an estimate; the final
              amount is confirmed before anything is charged.
            </p>
          </div>
          <Link href="/user/services" className="text-xs font-bold text-brand no-underline">
            {language === 'fr' ? 'Tous les services' : 'All services'} →
          </Link>
        </div>

        <ServiceOrderForm service="handyman" />
      </div>
    </DashboardShell>
  );
}
