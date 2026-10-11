'use client';

import React, { Suspense } from 'react';
import { SubdomainLogin } from '@/components/auth/SubdomainLogin';
import LoadingSpinner from '@/components/loading-spinner';

export default function AgencyLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <SubdomainLogin
        roleKey="agency"
        title="Eatalyft Agency Partner Portal"
        subtitle="Manage fleet operations, bookings, and agency commissions"
        heroImage="/images/services/bus-booking.jpg"
        heroImageAlt="Intercity buses at a fleet terminal"
      />
    </Suspense>
  );
}
