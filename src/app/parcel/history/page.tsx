
'use client';

import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, PackageCheck, PackageSearch, PackageX } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';

type Parcel = { 
    id: string;
    trackingId: string;
    pickupLocation: string;
    dropoffLocation: string;
    price: number;
    createdAt: any; 
    status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled';
};

const statusIcons = {
    requested: <PackageSearch className="mr-2 h-4 w-4" />,
    in_transit: <PackageSearch className="mr-2 h-4 w-4" />,
    pickup: <PackageSearch className="mr-2 h-4 w-4" />,
    delivered: <PackageCheck className="mr-2 h-4 w-4 text-green-500" />,
    cancelled: <PackageX className="mr-2 h-4 w-4 text-destructive" />,
};

const statusColors = {
    requested: 'bg-yellow-500/10 text-yellow-500',
    in_transit: 'bg-blue-500/10 text-blue-500',
    pickup: 'bg-blue-500/10 text-blue-500',
    delivered: 'bg-green-500/10 text-green-500',
    cancelled: 'bg-destructive/10 text-destructive',
};

export default function ParcelHistoryPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);
  
  const parcelsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    // Temporarily removing orderBy to prevent index error. Create the index in Firebase console.
    return query(collection(firestore, 'parcels'), where('userId', '==', user.uid));
  }, [firestore, user]);

  const { data: parcels, isLoading: parcelsLoading, error: parcelsError } = useCollection<Parcel>(parcelsQuery);

  const { activeParcels, completedParcels } = useMemo(() => {
    if (!parcels) return { activeParcels: [], completedParcels: [] };
    const activeStatuses = ['requested', 'pickup', 'in_transit'];
    return {
      activeParcels: parcels.filter(p => activeStatuses.includes(p.status)),
      completedParcels: parcels.filter(p => !activeStatuses.includes(p.status)),
    };
  }, [parcels]);

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  const renderContent = (
    isLoading: boolean,
    error: Error | null,
    data: Parcel[],
    emptyMessage: string,
  ) => {
    if (isLoading) {
      return <p className="text-center text-muted-foreground mt-8">Loading history...</p>;
    }
    if (error) {
      return <p className="text-center text-destructive mt-8">Could not fetch history.</p>;
    }
    if (data.length === 0) {
      return <p className="text-center text-muted-foreground mt-8">{emptyMessage}</p>;
    }
    return (
        <div className="space-y-4 mt-6">
            {data.map(parcel => (
                 <Link href={`/parcel/${parcel.id}`} key={parcel.id}>
                    <Card className="hover:bg-secondary/50 transition-colors">
                        <CardHeader>
                        <CardTitle className="text-base flex justify-between">
                            <span>Parcel to {parcel.dropoffLocation.split(',')[0]}</span>
                             <Badge variant="outline" className="font-mono">{parcel.trackingId}</Badge>
                        </CardTitle>
                        <CardDescription>
                            Requested on {parcel.createdAt ? format(parcel.createdAt.toDate(), 'PPP') : 'N/A'}
                        </CardDescription>
                        </CardHeader>
                        <CardContent className="flex justify-between items-center">
                            <Badge className={statusColors[parcel.status]}>{statusIcons[parcel.status]} {parcel.status.replace('_', ' ')}</Badge>
                            <span className="text-lg font-bold">₣{parcel.price.toFixed(2)}</span>
                        </CardContent>
                    </Card>
                </Link>
            ))}
        </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/parcel">
              <ArrowLeft />
              <span className="sr-only">Back to Parcel</span>
            </Link>
          </Button>
          <h1 className="text-lg font-bold ml-4">Parcel History</h1>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">
        <div className="container mx-auto max-w-4xl">
          <Tabs defaultValue="active">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="completed">Completed</TabsTrigger>
            </TabsList>
            
            <TabsContent value="active">
                 {renderContent(parcelsLoading, parcelsError, activeParcels, "No active deliveries.")}
            </TabsContent>

            <TabsContent value="completed">
                {renderContent(parcelsLoading, parcelsError, completedParcels, "No completed deliveries found.")}
            </TabsContent>

          </Tabs>
        </div>
      </main>
    </div>
  );
}
