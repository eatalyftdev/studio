
'use client';

import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useRouter, usePathname } from 'next/navigation';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, PackageCheck, PackageSearch, PackageX, ChevronRight, Clock, MapPin, Receipt } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import BottomNav from '@/components/bottom-nav';
import { cn } from '@/lib/utils';

type Parcel = { 
    id: string;
    trackingId: string;
    pickupLocation: string;
    dropoffLocation: string;
    price: number;
    createdAt: any; 
    status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
};

const getStatusConfig = (status: string) => {
    const s = (status || 'requested').toLowerCase();
    switch (s) {
        case 'delivered': return { color: "text-green-500 border-green-500/20 bg-green-500/5", icon: PackageCheck };
        case 'cancelled': return { color: "text-destructive border-destructive/20 bg-destructive/5", icon: PackageX };
        case 'requested': return { color: "text-primary border-primary/20 bg-primary/5", icon: PackageSearch, pulse: true };
        default: return { color: "text-blue-500 border-blue-500/20 bg-blue-500/5", icon: Clock };
    }
};

const ParcelCard = ({ parcel }: { parcel: Parcel }) => {
    const router = useRouter();
    const config = getStatusConfig(parcel.status);
    const StatusIcon = config.icon;
    
    const safeDate = parcel.createdAt?.toDate ? parcel.createdAt.toDate() : (parcel.createdAt?.seconds ? new Date(parcel.createdAt.seconds * 1000) : new Date());

    return (
        <div 
            onClick={() => router.push(`/history/parcel/${parcel.id}`)}
            className="group relative flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 active:scale-[0.98] shadow-sm hover:shadow-xl overflow-hidden cursor-pointer"
        >
            <div className="flex justify-between items-start">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[9px] font-black h-5 border-primary/20 text-primary uppercase tracking-widest px-2">
                            #{parcel.trackingId}
                        </Badge>
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                            {format(safeDate, 'MMM d, yyyy')}
                        </span>
                    </div>
                    <h3 className="text-sm font-black uppercase tracking-tight pt-1 leading-none">
                        Delivery to {parcel.dropoffLocation.split(',')[0]}
                    </h3>
                </div>
                <div className="text-right">
                    <p className="text-lg font-black text-foreground leading-none">₣{parcel.price.toLocaleString()}</p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Settlement</p>
                </div>
            </div>

            <div className="relative pl-4 space-y-3">
                <div className="absolute left-[5px] top-1.5 bottom-1.5 w-0.5 border-l border-dashed border-border/50"></div>
                <div className="flex items-center gap-3 relative">
                    <div className="size-2 rounded-full bg-border absolute -left-[14.5px]"></div>
                    <p className="text-xs font-bold truncate text-muted-foreground">{parcel.pickupLocation.split(',')[0]}</p>
                </div>
                <div className="flex items-center gap-3 relative">
                    <div className="size-2 rounded-full bg-primary absolute -left-[14.5px] shadow-[0_0_8px_rgba(242,13,13,0.4)]"></div>
                    <p className="text-xs font-black truncate">{parcel.dropoffLocation.split(',')[0]}</p>
                </div>
            </div>

            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/10">
                <div className={cn(
                    "flex items-center gap-1.5 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest",
                    config.color
                )}>
                    {config.pulse && <span className="size-1.5 rounded-full bg-primary animate-pulse mr-0.5"></span>}
                    <StatusIcon size={10} />
                    {parcel.status.replace('_', ' ')}
                </div>
                <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary transition-all" />
            </div>
            
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function ParcelHistoryPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login?next=' + encodeURIComponent(pathname));
    }
  }, [isUserLoading, user, router]);
  
  const parcelsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
        collection(firestore, 'parcels'), 
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc')
    );
  }, [firestore, user]);

  const { data: parcels, isLoading: parcelsLoading } = useCollection<Parcel>(parcelsQuery);

  const { activeParcels, completedParcels } = useMemo(() => {
    if (!parcels) return { activeParcels: [], completedParcels: [] };
    const active = ['requested', 'pickup', 'in_transit', 'assigned'];
    return {
      activeParcels: parcels.filter(p => p.id !== '_init' && active.includes(p.status)),
      completedParcels: parcels.filter(p => p.id !== '_init' && !active.includes(p.status)),
    };
  }, [parcels]);

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-700">
      <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center p-4">
          <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
            <ArrowLeft className="size-5" />
          </Button>
          <div className="flex flex-col ml-3">
            <h1 className="text-base font-black uppercase tracking-[0.2em]">Logistics Ledger</h1>
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">E-send Transaction Node</p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-32">
        <Tabs defaultValue="active" className="w-full">
          <TabsList className="grid w-full grid-cols-2 bg-background border-b border-border/50 h-14 rounded-none p-0">
            <TabsTrigger value="active" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent font-black text-[10px] uppercase tracking-[0.2em]">Active Missions ({activeParcels.length})</TabsTrigger>
            <TabsTrigger value="completed" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent font-black text-[10px] uppercase tracking-[0.2em]">Completed Orders ({completedParcels.length})</TabsTrigger>
          </TabsList>
          
          <div className="p-6">
            <TabsContent value="active" className="m-0 space-y-4">
                {parcelsLoading ? (
                    <div className="py-20 flex justify-center"><LoadingSpinner /></div>
                ) : activeParcels.length > 0 ? (
                    activeParcels.map(parcel => (
                        <ParcelCard key={parcel.id} parcel={parcel} />
                    ))
                ) : (
                    <div className="flex flex-col items-center justify-center py-24 text-center opacity-30 grayscale">
                        <div className="size-20 rounded-[2rem] bg-secondary flex items-center justify-center mb-6">
                            <PackageSearch size={40} />
                        </div>
                        <p className="text-xs font-black uppercase tracking-[0.3em]">No Active Missions</p>
                    </div>
                )}
            </TabsContent>

            <TabsContent value="completed" className="m-0 space-y-4">
                {parcelsLoading ? (
                    <div className="py-20 flex justify-center"><LoadingSpinner /></div>
                ) : completedParcels.length > 0 ? (
                    completedParcels.map(parcel => (
                        <ParcelCard key={parcel.id} parcel={parcel} />
                    ))
                ) : (
                    <div className="flex flex-col items-center justify-center py-24 text-center opacity-30 grayscale">
                        <div className="size-20 rounded-[2rem] bg-secondary flex items-center justify-center mb-6">
                            <Receipt size={40} />
                        </div>
                        <p className="text-xs font-black uppercase tracking-[0.3em]">Log is Empty</p>
                    </div>
                )}
            </TabsContent>
          </div>
        </Tabs>
      </main>
      <BottomNav />
    </div>
  );
}
