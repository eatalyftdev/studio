'use client';

import { Suspense } from 'react';
import SiteNav from '@/components/marketing/site-nav';
import LoadingSpinner from '@/components/loading-spinner';
import WhatsAppSignupFlow from '@/components/auth/WhatsAppSignupFlow';

export default function UserSignupPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
        <Suspense fallback={<LoadingSpinner />}>
          <WhatsAppSignupFlow />
        </Suspense>
      </main>
    </div>
  );
}
