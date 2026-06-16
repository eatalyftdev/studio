'use client';

import { Suspense } from 'react';
import LoginForm from '@/components/auth/LoginForm';
import LoadingSpinner from '@/components/loading-spinner';

export default function CustomerLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <LoginForm role="customer" accentColor="#ef4444" />
    </Suspense>
  );
}
