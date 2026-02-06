'use client';

import React, { useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LayoutDashboard, Receipt, Utensils, Star, Settings, Bell, ChevronDown } from 'lucide-react';
import DesktopVendorDashboard from './desktop-dashboard';
import VendorOrdersPage from '@/app/vendor/orders/page';
import VendorMenuPage from '@/app/vendor/menu/page';
import VendorReviewsPage from '@/app/vendor/reviews/page';
import { Button } from '../ui/button';
import Link from 'next/link';
import { useDoc, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '../loading-spinner';
import { Badge } from '../ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { VerifiedBadge } from '../ui/verified-badge';
import { cn } from '@/lib/utils';

type VendorProfile = {
  name: string;
  isOpen: boolean;
  isVerified: boolean;
  photoUrl?: string;
};

export default function MobileVendorDashboard() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();

  const vendorRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'vendors', user.uid);
  }, [firestore, user]);

  const { data: vendorProfile, isLoading: isProfileLoading } = useDoc<VendorProfile>(vendorRef);

  if (isUserLoading || isProfileLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="bg-background min-h-screen flex flex-col pb-24 animate-in fade-in duration-700 font-display">
       <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 py-4 flex justify-between items-center">
        <div className="flex flex-col">
            <h1 className="text-xl font-black uppercase tracking-tighter text-foreground">{vendorProfile?.name || 'Vendor Hub'}</h1>
            {vendorProfile && (
                <div className="flex items-center gap-2 mt-1">
                    <div className={cn("size-1.5 rounded-full animate-pulse", vendorProfile.isOpen ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]" : "bg-destructive")}></div>
                    <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                        {vendorProfile.isOpen ? 'Active Kitchen' : 'Offline Mode'}
                    </span>
                </div>
            )}
        </div>
        <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="icon" className="relative size-10 rounded-2xl bg-secondary/50">
                <Link href="/notifications">
                    <Bell className="size-5" />
                    <span className="absolute top-2 right-2 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                    </span>
                </Link>
            </Button>
            <Link href="/vendor/profile" className="relative group active:scale-95 transition-transform">
                <Avatar className="size-10 border-2 border-primary/20 group-hover:border-primary transition-all rounded-xl">
                    <AvatarImage src={vendorProfile?.photoUrl || user?.photoURL || ''} />
                    <AvatarFallback className="font-black bg-secondary text-primary">{vendorProfile?.name?.[0] || user?.displayName?.[0]}</AvatarFallback>
                </Avatar>
                {vendorProfile?.isVerified && 
                    <div className="absolute -bottom-1 -right-1">
                        <VerifiedBadge className="size-4 border-2 border-background" />
                    </div>
                }
            </Link>
        </div>
       </header>

        <main className="flex-1 overflow-y-auto no-scrollbar">
            <Tabs defaultValue="dashboard" className="w-full">
                <div className="sticky top-0 z-40 bg-background/95 backdrop-blur-md py-4 px-6 border-b border-border/50 shadow-sm">
                    <TabsList className="grid w-full grid-cols-4 bg-secondary/30 h-12 p-1 rounded-2xl border border-border/10">
                        <TabsTrigger value="dashboard" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-md data-[state=active]:bg-background"><LayoutDashboard size={16} /></TabsTrigger>
                        <TabsTrigger value="orders" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-md data-[state=active]:bg-background"><Receipt size={16} /></TabsTrigger>
                        <TabsTrigger value="menu" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-md data-[state=active]:bg-background"><Utensils size={16} /></TabsTrigger>
                        <TabsTrigger value="reviews" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-md data-[state=active]:bg-background"><Star size={16} /></TabsTrigger>
                    </TabsList>
                </div>
                
                <TabsContent value="dashboard" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0">
                    <div className="p-0">
                        <DesktopVendorDashboard />
                    </div>
                </TabsContent>
                <TabsContent value="orders" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0">
                    <div className="p-0 -mt-6">
                        <VendorOrdersPage />
                    </div>
                </TabsContent>
                <TabsContent value="menu" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0">
                    <div className="p-0 -mt-6">
                        <VendorMenuPage />
                    </div>
                </TabsContent>
                <TabsContent value="reviews" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0">
                    <div className="p-0 -mt-6">
                        <VendorReviewsPage />
                    </div>
                </TabsContent>
            </Tabs>
        </main>
    </div>
  );
}
