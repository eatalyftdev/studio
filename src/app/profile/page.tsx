
'use client';

import { useUser, useAuth, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import BottomNav from '@/components/bottom-nav';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { LogOut, ChevronRight, User as UserIcon, History, Settings, LifeBuoy, Wallet, Star, CreditCard, Map, Badge, Bell, Moon, ArrowLeft, Sun, Car } from 'lucide-react';
import Link from 'next/link';
import { doc, collection, query } from 'firebase/firestore';
import { Switch } from '@/components/ui/switch';
import { useState, useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { Ride } from '@/lib/types';

type UserProfile = {
  wallet: {
    balance?: number;
    points?: number;
  };
  isVerified?: boolean; // Assuming a verification status might exist
};

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const firestore = useFirestore();
  const [isDarkTheme, setIsDarkTheme] = useState(true);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);

  const ridesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/rides`));
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: rides, isLoading: areRidesLoading } = useCollection<Ride>(ridesQuery);
  const totalRides = rides ? rides.filter(r => r.id !== '_init').length : 0;

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    setIsDarkTheme(isDark);
  }, []);

  const toggleTheme = (checked: boolean) => {
    setIsDarkTheme(checked);
    if (checked) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  };


  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/');
    }
  };

  if (isUserLoading || isProfileLoading || areRidesLoading || !user) {
    return <LoadingSpinner />;
  }

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };
  
  const accountItems = [
    { label: 'Payment Methods', href: '/profile/wallet', icon: CreditCard, detail: 'Visa ending in 4242' },
    { label: 'Order History', href: '/profile/history', icon: History, detail: null },
    { label: 'Saved Places', href: '#', icon: Map, detail: null, disabled: true },
    { label: 'KYC Verification', href: '#', icon: Badge, detail: 'Action Required', detailColor: 'text-primary', disabled: true },
  ];
  
  const preferencesItems = [
    { type: 'toggle', label: 'Push Notifications', icon: Bell },
    { type: 'toggle', label: 'Dark Mode', icon: Moon },
    { type: 'link', label: 'Security & FaceID', href: '#', icon: 'lock', disabled: true },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
       <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md border-b">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft />
              <span className="sr-only">Back</span>
          </Button>
          <h1 className="text-lg font-bold flex-1 text-center pr-10">Profile &amp; Settings</h1>
        </div>
      </header>
      <main className="flex-1 pb-24">
        <div className="container mx-auto max-w-2xl">
          <section className="flex flex-col items-center pt-6 pb-8 px-4 w-full">
            <div className="relative mb-4 group">
                <Avatar className="h-28 w-28 ring-4 ring-background shadow-xl">
                  <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
                  <AvatarFallback className="text-4xl">{getInitials(user.displayName)}</AvatarFallback>
                </Avatar>
                <div className="absolute bottom-0 right-0 bg-primary text-white rounded-full p-1.5 ring-4 ring-background flex items-center justify-center">
                    <UserIcon className="h-4 w-4" />
                </div>
            </div>
            <div className="flex flex-col items-center justify-center gap-1 mb-6">
                <h1 className="text-2xl font-bold">{user.displayName}</h1>
                {userProfile?.isVerified && (
                  <div className="flex items-center gap-2 bg-secondary px-3 py-1 rounded-full">
                      <Star className="h-4 w-4 text-primary" />
                      <p className="text-muted-foreground text-sm font-medium">Gold Member • 4.9 ★</p>
                  </div>
                )}
            </div>
            <Button className="w-full" asChild>
                <Link href="/profile/edit">Edit Profile</Link>
            </Button>
          </section>

          <section className="px-4 mb-8">
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                <Card className="flex-1 min-w-[100px] flex flex-col gap-1 p-4 items-center text-center">
                    <div className="p-2 bg-primary/10 rounded-full mb-1 text-primary"><Car className="h-6 w-6"/></div>
                    <p className="text-2xl font-bold">{totalRides}</p>
                    <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">Total Rides</p>
                </Card>
                <Card className="flex-1 min-w-[100px] flex flex-col gap-1 p-4 items-center text-center">
                    <div className="p-2 bg-primary/10 rounded-full mb-1 text-primary"><Star className="h-6 w-6"/></div>
                    <p className="text-2xl font-bold">{userProfile?.wallet?.points || 0}</p>
                    <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">Points</p>
                </Card>
                <Card className="flex-1 min-w-[100px] flex flex-col gap-1 p-4 items-center text-center">
                     <div className="p-2 bg-primary/10 rounded-full mb-1 text-primary"><Wallet className="h-6 w-6"/></div>
                    <p className="text-2xl font-bold">₣{userProfile?.wallet?.balance?.toFixed(0) ?? '0'}</p>
                    <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">Balance</p>
                </Card>
            </div>
          </section>
          
          <div className="flex flex-col gap-6 px-4">
            <div className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-sm font-bold uppercase tracking-widest pl-2">Account</h3>
              <Card className="p-0 overflow-hidden">
                <div className="divide-y divide-border">
                  {accountItems.map((item, index) => (
                    <Link key={index} href={item.disabled ? '#' : item.href} aria-disabled={item.disabled} tabIndex={item.disabled ? -1 : undefined}>
                      <div className="flex items-center gap-4 p-4 hover:bg-accent cursor-pointer aria-disabled:pointer-events-none aria-disabled:opacity-50">
                        <div className="flex items-center justify-center rounded-lg bg-secondary text-foreground shrink-0 size-10">
                          <item.icon className="h-5 w-5"/>
                        </div>
                        <div className="flex flex-col flex-1">
                          <p className="font-medium">{item.label}</p>
                          {item.detail && <p className={`text-xs ${item.detailColor || 'text-muted-foreground'}`}>{item.detail}</p>}
                        </div>
                         {item.detailColor ? <Badge className="h-5 w-5 text-primary" /> : <ChevronRight className="h-5 w-5 text-muted-foreground" />}
                      </div>
                    </Link>
                  ))}
                </div>
              </Card>
            </div>

             <div className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-sm font-bold uppercase tracking-widest pl-2">Preferences</h3>
              <Card className="p-0 overflow-hidden">
                 <div className="divide-y divide-border">
                   <div className="flex items-center p-4">
                     <div className="flex items-center gap-4 flex-1">
                        <div className="flex items-center justify-center rounded-lg bg-secondary text-foreground shrink-0 size-10"><Bell className="h-5 w-5"/></div>
                        <p className="font-medium">Push Notifications</p>
                     </div>
                     <Switch defaultChecked/>
                   </div>
                   <div className="flex items-center p-4">
                     <div className="flex items-center gap-4 flex-1">
                        <div className="flex items-center justify-center rounded-lg bg-secondary text-foreground shrink-0 size-10">
                           {isDarkTheme ? <Moon className="h-5 w-5"/> : <Sun className="h-5 w-5"/>}
                        </div>
                        <p className="font-medium">Dark Mode</p>
                     </div>
                     <Switch checked={isDarkTheme} onCheckedChange={toggleTheme}/>
                   </div>
                    <Link href="#" aria-disabled={true} tabIndex={-1}>
                      <div className="flex items-center gap-4 p-4 hover:bg-accent cursor-pointer aria-disabled:pointer-events-none aria-disabled:opacity-50">
                        <div className="flex items-center justify-center rounded-lg bg-secondary text-foreground shrink-0 size-10">
                          <Wallet className="h-5 w-5"/>
                        </div>
                        <div className="flex flex-col flex-1">
                          <p className="font-medium">Security &amp; FaceID</p>
                        </div>
                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                      </div>
                    </Link>
                 </div>
              </Card>
            </div>

            <div className="flex flex-col gap-4 py-4 items-center">
              <Button onClick={handleLogout} variant="secondary" className="w-full">Log Out</Button>
              <button disabled className="text-sm text-muted-foreground hover:text-primary disabled:opacity-50">Delete Account</button>
              <p className="text-xs text-muted-foreground/50 mt-2">EATALYFT v2.4.0</p>
            </div>

          </div>

        </div>
      </main>
      <BottomNav />
    </div>
  );
}
