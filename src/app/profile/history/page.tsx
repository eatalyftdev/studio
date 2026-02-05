'use client';

import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import { collection, query, where, collectionGroup, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Utensils, Bus, ArrowLeft, Package, Search, X, MapPin, Receipt, Clock, ArrowRightLeft } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { FoodOrderCard } from '@/components/food-order-card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';

type Ride = { 
    id: string;
    pickupAddress: string; 
    dropoffAddress: string; 
    fare: number; 
    createdAt: any; 
    status: string; 
};

type FoodOrder = { 
    id: string; 
    vendorId: string; 
    totalAmount: number; 
    orderDate: any; 
    status: string; 
    items: { name: string; quantity: number }[] 
};

type BusBooking = { 
    id: string; 
    busId: string; 
    seatNumber: string; 
    bookingDate: any; 
    paymentStatus: string;
    from?: string;
    to?: string;
};

type Parcel = {
    id: string;
    trackingId: string;
    pickupLocation: string;
    dropoffLocation: string;
    price: number;
    status: string;
    createdAt: any;
};

const safeGetDate = (date: any): Date | null => {
    if (!date) return null;
    if (typeof date.toDate === 'function') return date.toDate();
    if (typeof date === 'object' && 'seconds' in date) return new Date(date.seconds * 1000);
    const d = new Date(date);
    return isNaN(d.getTime()) ? null : d;
}

export default function UnifiedHistoryPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);
  
  // Real-time Queries point to top-level collections where possible
  const ridesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'rides'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const foodOrdersQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collectionGroup(firestore, 'food_orders'), where('userId', '==', user.uid), orderBy('orderDate', 'desc'));
  }, [firestore, user]);
  
  const parcelsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'parcels'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const busBookingsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'bus'), where('userId', '==', user.uid), orderBy('departureDate', 'desc'));
  }, [firestore, user]);

  const { data: rides, isLoading: ridesLoading } = useCollection<Ride>(ridesQuery);
  const { data: foodOrders, isLoading: ordersLoading } = useCollection<FoodOrder>(foodOrdersQuery);
  const { data: parcels, isLoading: parcelsLoading } = useCollection<Parcel>(parcelsQuery);
  const { data: busBookings, isLoading: bookingsLoading } = useCollection<BusBooking>(busBookingsQuery);

  // Client-side Filtering Logic
  const filteredRides = useMemo(() => {
    if (!rides) return [];
    return rides.filter(r => 
        r.id !== '_init' && 
        (r.pickupAddress?.toLowerCase().includes(searchQuery.toLowerCase()) || 
         r.dropoffAddress?.toLowerCase().includes(searchQuery.toLowerCase()) ||
         r.status?.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [rides, searchQuery]);

  const filteredOrders = useMemo(() => {
    if (!foodOrders) return [];
    return foodOrders.filter(o => 
        o.id !== '_init' && 
        (o.status?.toLowerCase().includes(searchQuery.toLowerCase()) ||
         o.items?.some(i => i.name.toLowerCase().includes(searchQuery.toLowerCase())))
    );
  }, [foodOrders, searchQuery]);

  const filteredParcels = useMemo(() => {
    if (!parcels) return [];
    return parcels.filter(p => 
        p.id !== '_init' && 
        (p.trackingId?.toLowerCase().includes(searchQuery.toLowerCase()) || 
         p.dropoffLocation?.toLowerCase().includes(searchQuery.toLowerCase()) ||
         p.status?.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [parcels, searchQuery]);

  const filteredBookings = useMemo(() => {
    if (!busBookings) return [];
    return busBookings.filter(b => 
        b.id !== '_init' && 
        (b.id?.toLowerCase().includes(searchQuery.toLowerCase()) || 
         b.status?.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [busBookings, searchQuery]);

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  const EmptyState = ({ icon: Icon, message }: { icon: any, message: string }) => (
    <div className="flex flex-col items-center justify-center py-20 text-center opacity-40">
        <div className="size-20 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Icon className="size-10" />
        </div>
        <p className="text-sm font-bold uppercase tracking-widest">{message}</p>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x shadow-2xl">
      <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center p-4">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <h1 className="text-xl font-black uppercase tracking-tighter ml-2">Ecosystem History</h1>
        </div>
        <div className="px-4 pb-4">
            <div className="relative group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input 
                    className="h-12 bg-secondary/50 border-none rounded-xl pl-10 pr-10 text-sm font-bold placeholder:font-medium focus-visible:ring-primary/20" 
                    placeholder="Search addresses, IDs, items..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        <X size={16} />
                    </button>
                )}
            </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-32">
        <Tabs defaultValue="rides" className="w-full">
          <TabsList className="grid w-full grid-cols-4 bg-background border-b border-border/50 h-14 rounded-none p-0">
            <TabsTrigger value="rides" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"><Car size={18} /></TabsTrigger>
            <TabsTrigger value="orders" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"><Utensils size={18} /></TabsTrigger>
            <TabsTrigger value="parcels" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"><Package size={18} /></TabsTrigger>
            <TabsTrigger value="bookings" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"><Bus size={18} /></TabsTrigger>
          </TabsList>
          
          <div className="p-4">
            <TabsContent value="rides" className="m-0 space-y-4">
                {ridesLoading ? <LoadingSpinner /> : filteredRides.length > 0 ? (
                    filteredRides.map(ride => (
                        <Card key={ride.id} className="border-border/50 hover:shadow-md transition-shadow cursor-pointer overflow-hidden" onClick={() => router.push(`/ride/${ride.id}`)}>
                            <CardHeader className="p-4 pb-2">
                                <div className="flex justify-between items-start">
                                    <div className="space-y-1">
                                        <Badge variant="outline" className="text-[9px] font-black uppercase tracking-tighter h-5 px-1.5 border-primary/20 text-primary">#{ride.id.substring(0,8).toUpperCase()}</Badge>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                                            {safeGetDate(ride.createdAt) ? format(safeGetDate(ride.createdAt)!, 'MMM d, yyyy • p') : 'Recent'}
                                        </p>
                                    </div>
                                    <span className="text-lg font-black text-primary">₣{ride.fare.toLocaleString()}</span>
                                </div>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <div className="relative pl-4 space-y-3">
                                    <div className="absolute left-[5px] top-1.5 bottom-1.5 w-0.5 border-l border-dashed border-border"></div>
                                    <div className="flex items-center gap-2 relative">
                                        <div className="size-2 rounded-full bg-border absolute -left-[14px]"></div>
                                        <p className="text-xs font-bold truncate text-muted-foreground">{ride.pickupAddress}</p>
                                    </div>
                                    <div className="flex items-center gap-2 relative">
                                        <div className="size-2 rounded-full bg-primary absolute -left-[14px]"></div>
                                        <p className="text-xs font-black truncate">{ride.dropoffAddress}</p>
                                    </div>
                                </div>
                                <div className="mt-4 pt-3 border-t border-border/50 flex justify-between items-center">
                                    <Badge className="bg-secondary text-foreground text-[9px] font-black uppercase px-2 h-5">{ride.status.replace('_', ' ')}</Badge>
                                    <ArrowRightLeft className="size-3 text-muted-foreground opacity-30" />
                                </div>
                            </CardContent>
                        </Card>
                    ))
                ) : <EmptyState icon={Car} message={searchQuery ? "No matching rides" : "No ride history"} />}
            </TabsContent>

            <TabsContent value="orders" className="m-0 space-y-4">
                {ordersLoading ? <LoadingSpinner /> : filteredOrders.length > 0 ? (
                    filteredOrders.map(order => (
                        <FoodOrderCard key={order.id} order={order} />
                    ))
                ) : <EmptyState icon={Utensils} message={searchQuery ? "No matching orders" : "No culinary history"} />}
            </TabsContent>
            
            <TabsContent value="parcels" className="m-0 space-y-4">
                {parcelsLoading ? <LoadingSpinner /> : filteredParcels.length > 0 ? (
                    filteredParcels.map(parcel => (
                        <Card key={parcel.id} className="border-border/50 hover:shadow-md transition-shadow cursor-pointer overflow-hidden" onClick={() => router.push(`/parcel/${parcel.id}`)}>
                            <CardHeader className="p-4 pb-2">
                                <div className="flex justify-between items-start">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <Badge variant="outline" className="font-mono text-[9px] font-black h-5 border-orange-500/20 text-orange-600">#{parcel.trackingId}</Badge>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase">{safeGetDate(parcel.createdAt) ? format(safeGetDate(parcel.createdAt)!, 'MMM d') : ''}</span>
                                        </div>
                                        <CardTitle className="text-sm font-black uppercase tracking-tight pt-1">Delivery to {parcel.dropoffLocation.split(',')[0]}</CardTitle>
                                    </div>
                                    <span className="text-lg font-black text-primary">₣{parcel.price.toLocaleString()}</span>
                                </div>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <div className="flex items-center gap-2 mt-2">
                                    <Badge className="bg-orange-500/10 text-orange-600 border-orange-500/20 text-[9px] font-black uppercase px-2 h-5">{parcel.status.replace('_', ' ')}</Badge>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                ) : <EmptyState icon={Package} message={searchQuery ? "No matching parcels" : "No delivery history"} />}
            </TabsContent>

            <TabsContent value="bookings" className="m-0 space-y-4">
                {bookingsLoading ? <LoadingSpinner /> : filteredBookings.length > 0 ? (
                    filteredBookings.map(booking => (
                        <Card key={booking.id} className="border-border/50">
                            <CardHeader className="p-4 pb-2">
                                <div className="flex justify-between items-start">
                                    <CardTitle className="text-sm font-black uppercase tracking-tight">Bus Ticket #{booking.id.substring(0,6).toUpperCase()}</CardTitle>
                                    <Badge className="bg-green-500/10 text-green-600 border-green-500/20 text-[9px] font-black uppercase px-2 h-5">{booking.paymentStatus}</Badge>
                                </div>
                                <CardDescription className="text-[10px] font-bold uppercase tracking-widest pt-1">
                                    {booking.bookingDate ? format(safeGetDate(booking.bookingDate)!, 'PPP') : 'Scheduled'}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <div className="flex items-center gap-2 mt-2">
                                    <div className="size-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground">
                                        <Receipt size={14} />
                                    </div>
                                    <p className="text-xs font-bold">Seat {booking.seatNumber} • Terminal A</p>
                                </div>
                            </CardContent>
                        </Card>
                    ))
                ) : <EmptyState icon={Bus} message={searchQuery ? "No matching tickets" : "No travel history"} />}
            </TabsContent>
          </div>
        </Tabs>
      </main>
      <BottomNav />
    </div>
  );
}
