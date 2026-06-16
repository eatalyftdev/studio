'use client';

import { Suspense } from 'react';
import LoginForm from '@/components/auth/LoginForm';
import LoadingSpinner from '@/components/loading-spinner';

export default function BusOperatorLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <LoginForm role="bus_operator" title="Bus Operator Login" accentColor="#6366f1" />
    </Suspense>
  );
}
