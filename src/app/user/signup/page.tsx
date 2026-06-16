'use client';

import { Suspense } from 'react';
import UserOtpSignupForm from '@/components/auth/UserOtpSignupForm';
import LoadingSpinner from '@/components/loading-spinner';

export default function UserSignupPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <UserOtpSignupForm />
    </Suspense>
  );
}
