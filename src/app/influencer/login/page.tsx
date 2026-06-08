'use client';

import React, { Suspense } from 'react';
import { SubdomainLogin } from '@/components/auth/SubdomainLogin';
import LoadingSpinner from '@/components/loading-spinner';

export default function InfluencerLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <SubdomainLogin />
    </Suspense>
  );
}
