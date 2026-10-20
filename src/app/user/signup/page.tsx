'use client';

import { Suspense } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import WhatsAppSignupFlow from '@/components/auth/WhatsAppSignupFlow';
import { RoleAuthShell } from '@/components/auth/RoleAuthShell';

export default function UserSignupPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RoleAuthShell
        role="customer"
        type="signup"
        title="Create your EataLyft account"
        subtitle="Verify your phone on WhatsApp, then add your name and city."
      >
        <WhatsAppSignupFlow />
      </RoleAuthShell>
    </Suspense>
  );
}