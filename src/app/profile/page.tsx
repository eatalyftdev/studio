
'use client';

import { useUser, useAuth, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { LogOut, ChevronRight, User as UserIcon, History, Settings, LifeBuoy, Wallet, Star, CreditCard, Map, Badge, Bell, Moon, ArrowLeft, Sun, Car, Edit, Shield, Languages, BookOpen, HelpCircle, Tag } from 'lucide-react';
import Link from 'next/link';
import { doc, collection, query } from 'firebase/firestore';
import { useState, useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { Ride } from '@/lib/types';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';

type UserProfile = {
  wallet: {
    balance?: number;
    points?: number;
  };
  isVerified?: boolean;
};

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const firestore = useFirestore();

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
  
  const quickActions = [
    { label: 'Payment', href: '/profile/wallet', icon: CreditCard, detail: 'Manage cards' },
    { label: 'Saved Places', href: '#', icon: Map, detail: 'Home & Work', disabled: true },
    { label: 'Promos', href: '#', icon: Tag, detail: '2 Active', disabled: true },
    { label: 'Ride History', href: '/profile/history', icon: History, detail: 'Past trips' },
  ];

  const preferenceItems = [
    { label: 'Notifications', href: '/profile/settings', icon: Bell },
    { label: 'Security', href: '/profile/settings', icon: Shield, detail: 'Enabled' },
    { label: 'Language', href: '/profile/settings', icon: Languages, detail: 'English' },
  ];
  
  const supportItems = [
    { label: 'Help Center', href: '/contact', icon: HelpCircle },
    { label: 'Terms of Service', href: '/terms', icon: BookOpen },
  ];

  return (
    <div className="relative flex flex-col h-full min-h-screen w-full max-w-md mx-auto overflow-hidden border-x border-border shadow-2xl bg-background">
      <header className="sticky top-0 z-20 bg-background/90 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b border-white/5">
        <Button variant="ghost" size="icon" className="w-10 h-10 rounded-full" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <h1 className="text-lg font-bold tracking-tight">My Account</h1>
         <Link href="/profile/settings">
            <Button variant="ghost" size="icon" className="w-10 h-10 rounded-full">
                <Settings />
            </Button>
        </Link>
      </header>

      <main className="flex-1 overflow-y-auto pb-24 no-scrollbar">
        <div className="px-4 pt-6 pb-2">
            <div className="flex flex-col items-center gap-5">
                <div className="relative group cursor-pointer">
                     <div className="w-28 h-28 rounded-full p-1 border-2 border-primary border-dashed">
                        <Avatar className="w-full h-full">
                            <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
                            <AvatarFallback className="text-4xl">{getInitials(user.displayName)}</AvatarFallback>
                        </Avatar>
                     </div>
                     <Link href="/profile/edit" className="absolute bottom-0 right-0 bg-primary text-white rounded-full p-1.5 shadow-lg border-2 border-background-dark flex items-center justify-center">
                        <Edit className="h-4 w-4" />
                     </Link>
                </div>
                <div className="text-center space-y-1">
                    <h2 className="text-2xl font-bold tracking-tight">{user.displayName || 'Eatalyft User'}</h2>
                     <div className="flex items-center justify-center gap-2">
                        {userProfile?.isVerified && (
                           <>
                            <Star className="text-amber-400 text-lg fill-current"/>
                            <span className="text-primary font-semibold text-sm uppercase tracking-wider">Gold Member</span>
                           </>
                        )}
                    </div>
                </div>
                <Button className="w-full max-w-[200px] h-10 rounded-full bg-primary hover:bg-red-600 active:scale-95 transition-all text-white font-bold text-sm shadow-[0_4px_14px_0_rgba(242,13,13,0.39)]" asChild>
                    <Link href="/profile/edit">Edit Profile</Link>
                </Button>
            </div>
        </div>

        <div className="px-4 py-6">
            <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-card-dark border border-white/5 shadow-sm">
                    <span className="text-2xl font-bold text-white">{totalRides}</span>
                    <span className="text-xs text-gray-400 font-medium uppercase tracking-wide mt-1">Rides</span>
                </div>
                <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-card-dark border border-white/5 shadow-sm">
                    <span className="text-2xl font-bold text-white">{userProfile?.wallet?.points?.toLocaleString() || 0}</span>
                    <span className="text-xs text-gray-400 font-medium uppercase tracking-wide mt-1">Points</span>
                </div>
                <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-card-dark border border-white/5 shadow-sm">
                    <div className="flex items-center gap-1">
                        <span className="text-2xl font-bold text-white">4.9</span>
                        <Star className="text-amber-400 text-sm fill-current" />
                    </div>
                    <span className="text-xs text-gray-400 font-medium uppercase tracking-wide mt-1">Rating</span>
                </div>
            </div>
        </div>
        
        <div className="px-4 pb-6">
             <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-4 pl-1">Quick Actions</h3>
             <div className="grid grid-cols-2 gap-3">
                {quickActions.map(action => (
                    <Link key={action.label} href={action.href} className={cn("group flex flex-col gap-3 p-4 rounded-xl bg-card-dark border border-white/5 active:bg-white/10 transition-colors text-left", action.disabled && "opacity-50 pointer-events-none")}>
                       <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                            <action.icon/>
                        </div>
                        <div>
                            <p className="font-bold text-sm text-white">{action.label}</p>
                            <p className="text-xs text-gray-400">{action.detail}</p>
                        </div>
                    </Link>
                ))}
             </div>
        </div>

         <div className="px-4 space-y-6">
            <div>
                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-3 pl-1">Preferences</h3>
                <div className="flex flex-col rounded-xl bg-card-dark border border-white/5 overflow-hidden">
                    {preferenceItems.map(item => (
                        <Link href={item.href} key={item.label} className="flex items-center justify-between p-4 border-b border-white/5 last:border-b-0 active:bg-white/5 cursor-pointer">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-white/10 text-white"><item.icon /></div>
                                <span className="font-medium text-white">{item.label}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                {item.detail && <span className="text-xs text-green-500 font-bold">{item.detail}</span>}
                                <ChevronRight className="text-gray-400 h-4 w-4" />
                            </div>
                        </Link>
                    ))}
                </div>
            </div>
            <div>
                <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-3 pl-1">Support</h3>
                <div className="flex flex-col rounded-xl bg-card-dark border border-white/5 overflow-hidden">
                     {supportItems.map(item => (
                        <Link href={item.href} key={item.label} className="flex items-center justify-between p-4 border-b border-white/5 last:border-b-0 active:bg-white/5 cursor-pointer">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-white/10 text-white"><item.icon /></div>
                                <span className="font-medium text-white">{item.label}</span>
                            </div>
                            <ChevronRight className="text-gray-400 h-4 w-4" />
                        </Link>
                    ))}
                </div>
            </div>
             <div className="pt-2 pb-6 flex flex-col gap-4">
                <Button onClick={handleLogout} variant="destructive" className="w-full py-3 rounded-xl border border-red-500/30 bg-transparent text-red-400 font-bold hover:bg-red-500/10 transition-colors flex items-center justify-center gap-2">
                    <LogOut/> Log Out
                </Button>
                <p className="text-center text-xs text-gray-600 font-medium">EATALYFT v2.0.1 (Build 450)</p>
            </div>
        </div>

      </main>
      <BottomNav />
    </div>
  );
}

