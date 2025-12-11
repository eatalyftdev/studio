
'use client';

import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { LiveActivity } from '@/components/dashboard/live-activity';
import { RecentActivity } from '@/components/dashboard/recent-activity';
import BottomNav from '@/components/bottom-nav';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';

export default function ActivityPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background pb-24">
       <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md border-b">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft />
              <span className="sr-only">Back</span>
          </Button>
          <h1 className="text-lg font-bold flex-1 text-center pr-10">Activity</h1>
        </div>
      </header>

      <main className="flex-1 p-4 space-y-8">
        <LiveActivity />
        <RecentActivity />
      </main>

      <BottomNav />
    </div>
  );
}
