'use client';

import Header from '@/components/header';
import Footer from '@/components/footer';
import { useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }
  
  const getFirstName = (displayName: string | null) => {
    if (!displayName) return 'User';
    return displayName.split(' ')[0];
  };

  return (
    <div className="flex min-h-screen flex-col bg-secondary">
      <Header />
      <main className="flex-1 p-4 md:p-8 lg:p-12">
        <div className="container mx-auto">
          <Card>
            <CardHeader>
              <CardTitle className="text-3xl font-bold font-headline">My Profile</CardTitle>
            </CardHeader>
            <CardContent>
              <p>Hi {getFirstName(user.displayName)}, your profile details will be displayed here.</p>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}
