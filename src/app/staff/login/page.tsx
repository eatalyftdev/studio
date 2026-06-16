'use client';

import { Suspense } from 'react';
import LoginForm from '@/components/auth/LoginForm';
import LoadingSpinner from '@/components/loading-spinner';

export default function StaffLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <LoginForm role="staff" title="Staff Login" accentColor="#06b6d4" />
    </Suspense>
  );
}
