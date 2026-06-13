'use client';

import React, { Suspense } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import UserOtpSignupForm from '@/components/auth/UserOtpSignupForm';

export default function UserSignupPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <UserOtpSignupForm />
    </Suspense>
  );
}
