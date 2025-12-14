
'use client';

import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LayoutDashboard, Receipt, Utensils, Star } from 'lucide-react';
import DesktopVendorDashboard from './desktop-dashboard';
import VendorOrdersPage from '@/app/vendor/orders/page';
import VendorMenuPage from '@/app/vendor/menu/page';
import VendorReviewsPage from '@/app/vendor/reviews/page';
import { Button } from '../ui/button';
import Link from 'next/link';

export default function MobileVendorDashboard() {
  return (
    <div className="p-4">
       <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Vendor Dashboard</h1>
        <Button asChild variant="outline" size="sm">
            <Link href="/vendor/profile">Profile</Link>
        </Button>
       </div>
        <Tabs defaultValue="dashboard" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="dashboard"><LayoutDashboard /></TabsTrigger>
            <TabsTrigger value="orders"><Receipt /></TabsTrigger>
            <TabsTrigger value="menu"><Utensils /></TabsTrigger>
            <TabsTrigger value="reviews"><Star /></TabsTrigger>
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
