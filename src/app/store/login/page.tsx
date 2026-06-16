'use client';

import { Suspense } from 'react';
import LoginForm from '@/components/auth/LoginForm';
import LoadingSpinner from '@/components/loading-spinner';

export default function StoreLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <LoginForm role="store" title="Store Login" accentColor="#22c55e" />
    </Suspense>
  );
}
