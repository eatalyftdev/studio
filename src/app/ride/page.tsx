'use client';

import Header from '@/components/header';
import Footer from '@/components/footer';
import { useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { MapPin } from 'lucide-react';

export default function RidePage() {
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
    <div className="flex min-h-screen flex-col bg-secondary">
      <Header />
      <main className="flex-1 p-4 md:p-8 lg:p-12">
        <div className="container mx-auto">
          <Card className="max-w-xl mx-auto">
            <CardHeader>
              <CardTitle className="text-3xl font-bold font-headline text-center">Book a Ride (LyftGo)</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="space-y-6">
                <div className="space-y-2">
                  <label htmlFor="pickup" className="font-medium">Pickup Location</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input id="pickup" placeholder="Enter pickup address" className="pl-10" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="dropoff" className="font-medium">Dropoff Location</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input id="dropoff" placeholder="Enter dropoff address" className="pl-10" />
                  </div>
                </div>
                <Button type="submit" className="w-full" size="lg">Find a Ride</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}
