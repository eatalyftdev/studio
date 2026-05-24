'use client';

import { Suspense } from 'react';
import RoleSignupForm from '@/components/auth/RoleSignupForm';
import LoadingSpinner from '@/components/loading-spinner';

export default function DispatchSignupPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RoleSignupForm role="dispatch" />
    </Suspense>
  );
}
