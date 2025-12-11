'use client';

import { useUser, useAuth } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import BottomNav from '@/components/bottom-nav';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { LogOut, ChevronRight, User as UserIcon, History, Settings, LifeBuoy, Wallet, Star } from 'lucide-react';
import Link from 'next/link';

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/');
    }
  };

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };

  const menuItems = [
    { label: 'Edit Profile', href: '/profile/edit', icon: UserIcon },
    { label: 'Payment & Wallet', href: '/profile/wallet', icon: Wallet },
    { label: 'Order History', href: '/profile/history', icon: History },
    { label: 'Leave a Review', href: '/profile/review', icon: Star },
    { label: 'Settings', href: '/profile/settings', icon: Settings },
    { label: 'Help & Support', href: '/profile/support', icon: LifeBuoy },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex-1 p-4 md:p-6 pb-24">
        <div className="container mx-auto max-w-2xl">
          <div className="flex flex-col items-center mb-8">
            <Avatar className="h-24 w-24 mb-4">
              <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
              <AvatarFallback className="text-3xl">{getInitials(user.displayName)}</AvatarFallback>
            </Avatar>
            <h1 className="text-2xl font-bold font-headline">{user.displayName}</h1>
            <p className="text-muted-foreground">{user.email}</p>
          </div>

          <Card>
            <CardContent className="p-2">
              <ul className="divide-y divide-border">
                {menuItems.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href} passHref>
                      <button className="w-full flex items-center justify-between p-4 hover:bg-accent rounded-lg">
                        <div className="flex items-center gap-4">
                           <item.icon className="h-5 w-5 text-muted-foreground" />
                           <span className="font-medium">{item.label}</span>
                        </div>
                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                      </button>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Button
            onClick={handleLogout}
            variant="ghost"
            className="w-full mt-8 text-destructive hover:text-destructive"
          >
            <LogOut className="mr-2 h-5 w-5" />
            Sign Out
          </Button>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
