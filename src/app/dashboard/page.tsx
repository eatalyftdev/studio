'use client';

import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import Header from '@/components/header';
import Footer from '@/components/footer';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Car,
  Utensils,
  Package,
  Bus,
  Wrench,
  User as UserIcon,
  DollarSign,
  Bell,
} from 'lucide-react';
import Link from 'next/link';

export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const router = useRouter();

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (userError || !user) {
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
          <h1 className="text-3xl font-bold font-headline mb-4">
            Welcome back, {getFirstName(user.displayName)}!
          </h1>
          <p className="text-muted-foreground mb-8">
            What would you like to do today?
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Main Services */}
            <Card className="col-span-1 md:col-span-2 lg:col-span-3">
              <CardHeader>
                <CardTitle>Our Services</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <ServiceButton icon={Car} label="Book a Ride" href="/ride" />
                <ServiceButton icon={Utensils} label="Order Food" href="/food" />
                <ServiceButton icon={Package} label="Send Parcel" href="/parcel" />
                <ServiceButton icon={Bus} label="Book a Bus" href="/bus" />
                <ServiceButton icon={Wrench} label="Find Handyman" href="/handyman" />
              </CardContent>
            </Card>

            {/* Account Management */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>My Account</CardTitle>
                <UserIcon className="h-6 w-6 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground mb-4">
                  Manage your profile and settings.
                </p>
                <Button asChild>
                  <Link href="/profile">Go to Profile</Link>
                </Button>
              </CardContent>
            </Card>

            {/* Wallet */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>My Wallet</CardTitle>
                <DollarSign className="h-6 w-6 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">$0.00</p>
                <p className="text-muted-foreground mb-4">
                  Current balance
                </p>
                <Button variant="secondary">Add Funds</Button>
              </CardContent>
            </Card>

            {/* Notifications */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Notifications</CardTitle>
                <Bell className="h-6 w-6 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  You have no new notifications.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function ServiceButton({ icon: Icon, label, href }: { icon: React.ElementType, label: string, href: string }) {
  return (
    <Button variant="outline" className="h-24 flex-col gap-2" asChild>
      <Link href={href}>
        <Icon className="h-8 w-8 text-primary" />
        <span>{label}</span>
      </Link>
    </Button>
  );
}
