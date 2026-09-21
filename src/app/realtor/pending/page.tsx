'use client';

/** /realtor/pending — realtor doc missing or not active. */
import Link from 'next/link';

export default function RealtorPendingPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
      <div className="text-6xl" aria-hidden="true">🏠</div>
      <h1 className="mt-4 text-2xl font-black tracking-tight">Workspace pending</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your realtor profile isn&apos;t active yet. Complete onboarding in the Realtor app
        (profile + KYC verification), then return here.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Link href="/profile/verify" className="inline-flex h-11 items-center justify-center rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white">
          Verify identity
        </Link>
        <Link href="/listings" className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-6 text-sm font-bold">
          Browse listings
        </Link>
      </div>
    </div>
  );
}
