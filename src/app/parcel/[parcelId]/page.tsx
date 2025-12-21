
'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDoc, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, MapPin, Package, PackageCheck, PackageSearch, PackageX, Copy } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';

type Parcel = {
  id: string;
  trackingId: string;
  pickupLocation: string;
  dropoffLocation: string;
  price: number;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled';
  createdAt: any;
};

const statusInfo = {
  requested: { text: "We've received your request and are finding a nearby agent.", icon: <PackageSearch /> },
  pickup: { text: 'An agent is on their way to pick up your package.', icon: <PackageSearch /> },
  in_transit: { text: 'Your package is on its way to the destination.', icon: <PackageSearch /> },
  delivered: { text: 'Your package has been successfully delivered.', icon: <PackageCheck /> },
  cancelled: { text: 'This delivery request has been cancelled.', icon: <PackageX /> },
};


export default function ParcelTrackingPage() {
  const router = useRouter();
  const params = useParams();
  const parcelId = params.parcelId as string;
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const parcelRef = useMemoFirebase(() => {
    if (!firestore || !parcelId) return null;
    return doc(firestore, 'parcels', parcelId);
  }, [firestore, parcelId]);

  const { data: parcel, isLoading } = useDoc<Parcel>(parcelRef);

  const handleCopyTrackingId = () => {
    if (parcel?.trackingId) {
        navigator.clipboard.writeText(parcel.trackingId);
        toast({ title: "Copied!", description: "Tracking ID copied to clipboard." });
    }
  }

  if (isLoading || isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!parcel) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-4 text-center">
        <h2 className="text-xl font-bold">Parcel Not Found</h2>
        <p className="text-muted-foreground">The delivery you're looking for doesn't exist or has been removed.</p>
        <Button onClick={() => router.back()} className="mt-4">Go Back</Button>
      </div>
    );
  }
  
  if (parcel.userId !== user?.uid) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-4 text-center">
        <h2 className="text-xl font-bold">Access Denied</h2>
        <p className="text-muted-foreground">You do not have permission to view this page.</p>
        <Button onClick={() => router.push('/dashboard')} className="mt-4">Go to Dashboard</Button>
      </div>
    );
  }
  
  const currentStatusInfo = statusInfo[parcel.status] || { text: 'Unknown status', icon: <Package />};


  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <h1 className="text-lg font-bold ml-4">Delivery Status</h1>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">
        <div className="container mx-auto max-w-2xl space-y-6">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-start">
                  <div>
                    <CardTitle>Tracking ID</CardTitle>
                    <CardDescription>Share this ID to allow others to track the parcel.</CardDescription>
                  </div>
                   <Badge variant="default" className="text-base font-mono cursor-pointer" onClick={handleCopyTrackingId}>
                        {parcel.trackingId}
                        <Copy className="ml-2 h-4 w-4"/>
                    </Badge>
              </div>
            </CardHeader>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center gap-4 space-y-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    {currentStatusInfo.icon}
                </div>
                <div>
                     <CardTitle className="capitalize">{parcel.status.replace('_', ' ')}</CardTitle>
                     <CardDescription>{currentStatusInfo.text}</CardDescription>
                </div>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
                <CardTitle>Route</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="relative pl-4">
                     <div className="absolute left-[24px] top-4 bottom-4 w-0.5 border-l-2 border-dashed border-border z-0"></div>
                     <div className="flex items-center gap-4 mb-6 relative z-10">
                        <div className="size-8 rounded-full bg-secondary flex items-center justify-center shrink-0 border"><MapPin className="h-4 w-4"/></div>
                        <div>
                            <p className="text-xs text-muted-foreground">FROM</p>
                            <p className="text-sm font-medium">{parcel.pickupLocation}</p>
                        </div>
                     </div>
                     <div className="flex items-center gap-4 relative z-10">
                        <div className="size-8 rounded-full bg-primary flex items-center justify-center shrink-0 border"><MapPin className="h-4 w-4 text-primary-foreground"/></div>
                        <div>
                            <p className="text-xs text-muted-foreground">TO</p>
                            <p className="text-sm font-medium">{parcel.dropoffLocation}</p>
                        </div>
                     </div>
                </div>
            </CardContent>
          </Card>

           <Card>
            <CardHeader>
                <CardTitle>Summary</CardTitle>
            </CardHeader>
             <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                    <span className="text-muted-foreground">Date Requested:</span>
                    <span className="font-medium">{parcel.createdAt ? format(parcel.createdAt.toDate(), 'PPP') : 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Fare:</span>
                    <span className="font-bold text-primary text-base">₣{parcel.price.toFixed(2)}</span>
                </div>
             </CardContent>
           </Card>

        </div>
      </main>
    </div>
  );
}
