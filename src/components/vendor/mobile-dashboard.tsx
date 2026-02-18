'use client';

import React, { useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LayoutDashboard, Receipt, Utensils, Star, Settings, Bell, ChevronDown, Activity, ShieldCheck, Zap } from 'lucide-react';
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

  if (isUserLoading || isProfileLoading) return <LoadingSpinner />;

  return (
    <div className="bg-background min-h-screen flex flex-col pb-24 animate-in fade-in duration-700 font-display">
       <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-4">
            <Link href="/vendor/profile" className="relative group active:scale-95 transition-transform shrink-0">
                <Avatar className="size-12 border-2 border-primary/20 group-hover:border-primary transition-all rounded-xl shadow-lg">
                    <AvatarImage src={vendorProfile?.photoUrl || user?.photoURL || ''} className="object-cover" />
                    <AvatarFallback className="font-black bg-secondary text-primary uppercase">{vendorProfile?.name?.[0] || user?.displayName?.[0]}</AvatarFallback>
                </Avatar>
                {vendorProfile?.isVerified && 
                    <div className="absolute -bottom-1 -right-1">
                        <VerifiedBadge className="size-4 border-2 border-background shadow-sm" />
                    </div>
                }
            </Link>
            <div className="flex flex-col min-w-0">
                <h1 className="text-xl font-black uppercase tracking-tighter text-foreground truncate max-w-[180px] leading-none">
                    {vendorProfile?.name || 'Vendor Hub'}
                </h1>
                {vendorProfile && (
                    <div className="flex items-center gap-2 mt-1.5">
                        <div className={cn("size-1.5 rounded-full", vendorProfile.isOpen ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)] animate-pulse" : "bg-destructive")}></div>
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
                            {vendorProfile.isOpen ? 'Hub Online' : 'Terminal Offline'}
                        </span>
                    </div>
                )}
            </div>
        </div>
        <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 border border-border/50">
                <Link href="/notifications">
                    <Bell size={20} />
                    <span className="absolute top-2.5 right-2.5 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                    </span>
                </Link>
            </Button>
        </div>
       </header>

        <main className="flex-1 flex flex-col overflow-hidden">
            <Tabs defaultValue="dashboard" className="w-full flex-1 flex flex-col">
                <div className="sticky top-0 z-40 bg-background/95 backdrop-blur-md py-4 px-6 border-b border-border/50 shadow-sm shrink-0">
                    <TabsList className="grid w-full grid-cols-4 bg-secondary/30 h-14 p-1.5 rounded-[1.5rem] border border-border/10">
                        <TabsTrigger value="dashboard" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-xl data-[state=active]:bg-background transition-all">
                            <LayoutDashboard size={18} />
                        </TabsTrigger>
                        <TabsTrigger value="orders" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-xl data-[state=active]:bg-background transition-all">
                            <Receipt size={18} />
                        </TabsTrigger>
                        <TabsTrigger value="menu" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-xl data-[state=active]:bg-background transition-all">
                            <Utensils size={18} />
                        </TabsTrigger>
                        <TabsTrigger value="reviews" className="flex flex-col gap-1 h-full rounded-xl data-[state=active]:shadow-xl data-[state=active]:bg-background transition-all">
                            <Star size={18} />
                        </TabsTrigger>
                    </TabsList>
                </div>
                
                <div className="flex-1 overflow-y-auto no-scrollbar">
                    <TabsContent value="dashboard" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0 pb-20">
                        <div className="p-0">
                            <DesktopVendorDashboard />
                        </div>
                    </TabsContent>
                    <TabsContent value="orders" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0 pb-20">
                        <div className="p-0 -mt-6">
                            <VendorOrdersPage />
                        </div>
                    </TabsContent>
                    <TabsContent value="menu" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0 pb-20">
                        <div className="p-0 -mt-6">
                            <VendorMenuPage />
                        </div>
                    </TabsContent>
                    <TabsContent value="reviews" className="animate-in fade-in slide-in-from-bottom-2 duration-700 m-0 pb-20">
                        <div className="p-0 -mt-6">
                            <VendorReviewsPage />
                        </div>
                    </TabsContent>
                </div>
            </Tabs>
        </main>

        <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-40">
            <div className="bg-background/80 backdrop-blur-xl border border-border/50 rounded-full px-6 py-2.5 pointer-events-auto flex items-center gap-4 shadow-2xl shadow-black/10 transition-all duration-700">
                <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="text-primary" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Hub Node AM-04</span>
                </div>
                <div className="w-px h-3 bg-border"></div>
                <div className="flex items-center gap-2">
                    <Activity size={14} className="text-primary animate-pulse" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Grid Active</span>
                </div>
            </div>
        </div>
    </div>
  );
}
