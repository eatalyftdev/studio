'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

const ROLE_DASHBOARD: Record<string, string> = {
  superadmin:   '/admin/dashboard',
  admin:        '/admin/dashboard',
  accountant:   '/ledger/dashboard',
  dispatch:     '/dispatch/dashboard',
  agency_owner: '/agency/dashboard',
  sub_agent:    '/station/dashboard',
  influencer:   '/creator/dashboard',
  creator:      '/creator/dashboard',
  driver:       '/driver/dashboard',
  agent:        '/agent/dashboard',
  handyman:     '/handyman/dashboard',
  nanny:        '/nanny/dashboard',
  maid:         '/nanny/dashboard',
  hotel:        '/hotel/dashboard',
  vendor:       '/vendor/dashboard',
  customer:     '/user/dashboard',
};

export default function PendingPage() {
  const router    = useRouter();
  const [email, setEmail] = useState('');

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { router.replace('/user/login'); return; }
      setEmail(user.email ?? '');
    });

    // Listen for profile status changes via Supabase Realtime
    let channel: ReturnType<typeof supabase.channel> | null = null;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;

      channel = supabase
        .channel(`pending-profile-${user.id}`)
        .on(
          'postgres_changes',
          {
            event:  'UPDATE',
            schema: 'public',
            table:  'profiles',
            filter: `id=eq.${user.id}`,
          },
          async (payload) => {
            const newStatus = payload.new?.status as string | undefined;
            const role      = payload.new?.role  as string | undefined;
            if (newStatus === 'active' && role) {
              const dest = ROLE_DASHBOARD[role] ?? '/user/dashboard';
              router.replace(dest);
            } else if (newStatus === 'suspended') {
              await supabase.auth.signOut();
              router.replace('/user/login?error=suspended');
            }
          }
        )
        .subscribe();
    });

    return () => { if (channel) supabase.removeChannel(channel); };
  }, [router]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/user/login');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center space-y-6">
        {/* Animated clock icon */}
        <div className="mx-auto w-20 h-20 rounded-full bg-amber-50 flex items-center justify-center">
          <svg className="w-10 h-10 text-amber-500 animate-spin" style={{ animationDuration: '3s' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-gray-900">Account Under Review</h1>
          <p className="text-gray-500 text-sm leading-relaxed">
            Your account <strong>{email}</strong> is being reviewed by our team. You&apos;ll be automatically
            redirected to your dashboard as soon as it&apos;s approved.
          </p>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800 text-left space-y-1">
          <p className="font-semibold">What happens next?</p>
          <ul className="list-disc list-inside space-y-1 text-amber-700">
            <li>Our team reviews your application within 24–48 hours</li>
            <li>You&apos;ll receive an email notification on approval</li>
            <li>This page will automatically redirect you when approved</li>
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <button
            onClick={() => window.location.reload()}
            className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition-colors"
          >
            Refresh Status
          </button>
          <button
            onClick={handleSignOut}
            className="w-full py-2.5 px-4 border border-gray-200 hover:bg-gray-50 text-gray-600 font-medium rounded-xl transition-colors"
          >
            Sign Out
          </button>
        </div>

        <p className="text-xs text-gray-400">
          Need help?{' '}
          <a href="mailto:support@eatalyft.com" className="text-red-600 hover:underline">
            support@eatalyft.com
          </a>
        </p>
      </div>
    </div>
  );
}
