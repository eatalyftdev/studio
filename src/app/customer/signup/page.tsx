'use client';

import { Suspense } from 'react';
import UserOtpSignupForm from '@/components/auth/UserOtpSignupForm';
import LoadingSpinner from '@/components/loading-spinner';

/**
 * Canonical customer signup page — wraps the existing phone OTP signup flow.
 * URL: /customer/signup
 * Legacy /user/signup redirects here.
 */
export default function CustomerSignupPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <UserOtpSignupForm />
    </Suspense>
  );
}
