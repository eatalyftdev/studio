'use client';

import React, { useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LayoutDashboard, Receipt, Utensils, Star, Settings, Bell } from 'lucide-react';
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
    return doc(firestore, 'users', user.uid); // Fetching from central users collection
  }, [firestore, user]);

  const { data: vendorProfile, isLoading: isProfileLoading } = useDoc<VendorProfile>(vendorRef);

  if (isUserLoading || isProfileLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="p-4">
       <div className="flex justify-between items-center mb-4">
        <div>
            <h1 className="text-xl font-bold">{vendorProfile?.name || 'Vendor Dashboard'}</h1>
            {vendorProfile && (
                <Badge variant={vendorProfile.isOpen ? 'default' : 'destructive'}>
                    {vendorProfile.isOpen ? 'Active' : 'Inactive'}
                </Badge>
            )}
        </div>
        <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="icon" className="relative rounded-full">
                <Link href="/notifications">
                    <Bell />
                    <span className="absolute top-2 right-2 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                    </span>
                </Link>
            </Button>
            <Link href="/vendor/profile" className="relative group">
                <Avatar className="h-10 w-10 border-2 border-primary">
                    <AvatarImage src={vendorProfile?.photoUrl || user?.photoURL || ''} />
                    <AvatarFallback>{vendorProfile?.name?.[0] || user?.displayName?.[0]}</AvatarFallback>
                </Avatar>
                {vendorProfile?.isVerified && 
                    <div className="absolute -bottom-1 -right-1">
                        <VerifiedBadge />
                    </div>
                }
            </Link>
        </div>
       </div>
        <Tabs defaultValue="dashboard" className="w-full">
        <TabsList className="grid w-full grid-cols-4 h-16">
            <TabsTrigger value="dashboard" className="flex flex-col gap-1 h-full"><LayoutDashboard /><span className="text-xs">Dashboard</span></TabsTrigger>
            <TabsTrigger value="orders" className="flex flex-col gap-1 h-full"><Receipt /><span className="text-xs">Orders</span></TabsTrigger>
            <TabsTrigger value="menu" className="flex flex-col gap-1 h-full"><Utensils /><span className="text-xs">Menu</span></TabsTrigger>
            <TabsTrigger value="reviews" className="flex flex-col gap-1 h-full"><Star /><span className="text-xs">Reviews</span></TabsTrigger>
        </TabsList>
        <TabsContent value="dashboard">
            <div className="pt-4 -m-4">
                 <DesktopVendorDashboard />
            </div>
        </TabsContent>
        <TabsContent value="orders">
             <div className="pt-4 -m-4">
                <VendorOrdersPage />
            </div>
        </TabsContent>
        <TabsContent value="menu">
             <div className="pt-4 -m-4">
                <VendorMenuPage />
            </div>
        </TabsContent>
        <TabsContent value="reviews">
             <div className="pt-4 -m-4">
                <VendorReviewsPage />
            </div>
        </TabsContent>
        </Tabs>
    </div>
  );
}
