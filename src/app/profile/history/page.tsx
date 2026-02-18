'use client';

import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Utensils, Bus, ArrowLeft, Package, Search, X, MapPin, Receipt, Clock, ArrowRightLeft, ChevronRight, LifeBuoy, AlertCircle, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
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
    departureDate: any; 
    status: string;
    from: string;
    to: string;
    price: number;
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

type SupportTicket = {
    id: string;
    subject: string;
    status: string;
    createdAt: any;
    priority: string;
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
  
  const ridesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'rides'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const foodOrdersQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'food_orders'), where('userId', '==', user.uid), orderBy('orderDate', 'desc'));
  }, [firestore, user]);
  
  const parcelsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'parcels'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const busBookingsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'bus'), where('userId', '==', user.uid), orderBy('departureDate', 'desc'));
  }, [firestore, user]);

  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'support_tickets'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const { data: rides, isLoading: ridesLoading } = useCollection<Ride>(ridesQuery);
  const { data: foodOrders, isLoading: ordersLoading } = useCollection<FoodOrder>(foodOrdersQuery);
  const { data: parcels, isLoading: parcelsLoading } = useCollection<Parcel>(parcelsQuery);
  const { data: busBookings, isLoading: bookingsLoading } = useCollection<BusBooking>(busBookingsQuery);
  const { data: tickets, isLoading: ticketsLoading } = useCollection<SupportTicket>(ticketsQuery);

  const filteredRides = useMemo(() => {
    if (!rides) return [];
    const q = (searchQuery || '').toLowerCase();
    return rides.filter(r => r.id !== '_init' && (
        (r.pickupAddress || '').toLowerCase().includes(q) || 
        (r.dropoffAddress || '').toLowerCase().includes(q) ||
        (r.status || '').toLowerCase().includes(q)
    ));
  }, [rides, searchQuery]);

  const filteredOrders = useMemo(() => {
    if (!foodOrders) return [];
    const q = (searchQuery || '').toLowerCase();
    return foodOrders.filter(o => o.id !== '_init' && (
        (o.status || '').toLowerCase().includes(q) ||
        o.items?.some(i => (i.name || '').toLowerCase().includes(q))
    ));
  }, [foodOrders, searchQuery]);

  const filteredParcels = useMemo(() => {
    if (!parcels) return [];
    const q = (searchQuery || '').toLowerCase();
    return parcels.filter(p => p.id !== '_init' && (
        (p.trackingId || '').toLowerCase().includes(q) || 
        (p.dropoffLocation || '').toLowerCase().includes(q) ||
        (p.status || '').toLowerCase().includes(q)
    ));
  }, [parcels, searchQuery]);

  const filteredBookings = useMemo(() => {
    if (!busBookings) return [];
    const q = (searchQuery || '').toLowerCase();
    return busBookings.filter(b => b.id !== '_init' && (
        (b.from || '').toLowerCase().includes(q) ||
        (b.to || '').toLowerCase().includes(q) ||
        (b.status || '').toLowerCase().includes(q)
    ));
  }, [busBookings, searchQuery]);

  const filteredTickets = useMemo(() => {
    if (!tickets) return [];
    const q = (searchQuery || '').toLowerCase();
    return tickets.filter(t => t.id !== '_init' && (
        (t.subject || '').toLowerCase().includes(q) ||
        (t.status || '').toLowerCase().includes(q)
    ));
  }, [tickets, searchQuery]);

  if (isUserLoading || !user) return <LoadingSpinner />;

  const EmptyState = ({ icon: Icon, message }: { icon: any, message: string }) => (
    <div className="flex flex-col items-center justify-center py-24 text-center opacity-30 grayscale">
        <div className="size-20 rounded-[2.5rem] bg-secondary flex items-center justify-center mb-6">
            <Icon size={40} className="text-muted-foreground" />
        </div>
        <p className="text-xs font-black uppercase tracking-[0.3em]">{message}</p>
    </div>
  );

  const handleNavigateToDetail = (type: string, id: string) => {
      if (type === 'support') {
          router.push(`/profile/support/${id}`);
      } else {
          router.push(`/history/${type}/${id}`);
      }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-700">
      <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md border-b border-border/50">
        <div className="flex items-center p-4">
          <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
            <ArrowLeft size={5} />
          </Button>
          <div className="flex flex-col ml-3">
            <h1 className="text-base font-black uppercase tracking-[0.2em]">Mission Ledger</h1>
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Global Ecosystem Audit</p>
          </div>
        </div>
        <div className="px-4 pb-4">
            <div className="relative group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input 
                    className="h-12 bg-secondary/50 border-none rounded-xl pl-10 pr-10 text-sm font-bold placeholder:font-medium focus-visible:ring-primary/20" 
                    placeholder="Search IDs, routes, items..." 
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
          <TabsList className="grid w-full grid-cols-5 bg-background border-b border-border/50 h-14 rounded-none p-0">
            <TabsTrigger value="rides" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent font-black text-[10px] uppercase transition-all px-0">RIDES</TabsTrigger>
            <TabsTrigger value="orders" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent font-black text-[10px] uppercase transition-all px-0">EATZ</TabsTrigger>
            <TabsTrigger value="parcels" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent font-black text-[10px] uppercase transition-all px-0">PARCELS</TabsTrigger>
            <TabsTrigger value="bookings" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent font-black text-[10px] uppercase transition-all px-0">TRAVEL</TabsTrigger>
            <TabsTrigger value="support" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent font-black text-[10px] uppercase transition-all px-0">SUPPORT</TabsTrigger>
          </TabsList>
          
          <div className="p-4">
            <TabsContent value="rides" className="m-0 space-y-4">
                {ridesLoading ? <div className="py-20 flex justify-center"><LoadingSpinner /></div> : filteredRides.length > 0 ? (
                    filteredRides.map(ride => (
                        <div key={ride.id} onClick={() => handleNavigateToDetail('ride', ride.id)} className="group relative flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all active:scale-[0.98] shadow-sm cursor-pointer">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <Badge variant="outline" className="text-[9px] font-black uppercase tracking-tighter h-5 px-1.5 border-primary/20 text-primary">#{ride.id.substring(0,8).toUpperCase()}</Badge>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                                        {safeGetDate(ride.createdAt) ? format(safeGetDate(ride.createdAt)!, 'MMM d, p') : ''}
                                    </p>
                                </div>
                                <span className="text-lg font-black text-foreground">₣{(ride.fare || 0).toLocaleString()}</span>
                            </div>
                            <div className="relative pl-4 space-y-3">
                                <div className="absolute left-[5px] top-1.5 bottom-1.5 w-0.5 border-l border-dashed border-border/50"></div>
                                <div className="flex items-center gap-2 relative">
                                    <div className="size-2 rounded-full bg-border absolute -left-[14.5px]"></div>
                                    <p className="text-xs font-bold truncate text-muted-foreground">{ride.pickupAddress}</p>
                                </div>
                                <div className="flex items-center gap-2 relative">
                                    <div className="size-2 rounded-full bg-primary absolute -left-[14.5px]"></div>
                                    <p className="text-xs font-black truncate">{ride.dropoffAddress}</p>
                                </div>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-border/10">
                                <Badge className="bg-secondary text-foreground text-[9px] font-black uppercase px-2 h-5">{(ride.status || 'LOGGED').replace('_', ' ')}</Badge>
                                <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 transition-all" />
                            </div>
                        </div>
                    ))
                ) : <EmptyState icon={Car} message={searchQuery ? "No matching rides" : "No ride history"} />}
            </TabsContent>

            <TabsContent value="orders" className="m-0 space-y-4">
                {ordersLoading ? <div className="py-20 flex justify-center"><LoadingSpinner /></div> : filteredOrders.length > 0 ? (
                    filteredOrders.map(order => (
                        <div key={order.id} onClick={() => handleNavigateToDetail('food', order.id)} className="group relative flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-emerald-500/30 transition-all active:scale-[0.98] shadow-sm cursor-pointer">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <div className="size-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                                            <Utensils size={16} />
                                        </div>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase">{safeGetDate(order.orderDate) ? format(safeGetDate(order.orderDate)!, 'MMM d, p') : ''}</p>
                                    </div>
                                    <h3 className="text-sm font-black uppercase tracking-tight pt-1 leading-none">{order.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'Culinary Order'}</h3>
                                </div>
                                <span className="text-lg font-black text-emerald-600">₣{(order.totalAmount || 0).toLocaleString()}</span>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-border/10">
                                <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[9px] font-black uppercase px-2 h-5">{(order.status || 'LOGGED').replace('_', ' ')}</Badge>
                                <ChevronRight className="size-4 text-muted-foreground opacity-30" />
                            </div>
                        </div>
                    ))
                ) : <EmptyState icon={Utensils} message={searchQuery ? "No matching orders" : "No culinary history"} />}
            </TabsContent>
            
            <TabsContent value="parcels" className="m-0 space-y-4">
                {parcelsLoading ? <div className="py-20 flex justify-center"><LoadingSpinner /></div> : filteredParcels.length > 0 ? (
                    filteredParcels.map(parcel => (
                        <div key={parcel.id} onClick={() => handleNavigateToDetail('parcel', parcel.id)} className="group relative flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-orange-500/30 transition-all active:scale-[0.98] shadow-sm cursor-pointer">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <Badge variant="outline" className="font-mono text-[9px] font-black h-5 border-orange-500/20 text-orange-600">#{parcel.trackingId}</Badge>
                                        <span className="text-[10px] font-bold text-muted-foreground uppercase">{safeGetDate(parcel.createdAt) ? format(safeGetDate(parcel.createdAt)!, 'MMM d') : ''}</span>
                                    </div>
                                    <h3 className="text-sm font-black uppercase tracking-tight pt-1 leading-none">Delivery to {parcel.dropoffLocation.split(',')[0]}</h3>
                                </div>
                                <span className="text-lg font-black text-orange-600">₣{(parcel.price || 0).toLocaleString()}</span>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-border/10">
                                <Badge className="bg-orange-500/10 text-orange-600 border-orange-500/20 text-[9px] font-black uppercase px-2 h-5">{(parcel.status || 'LOGGED').replace('_', ' ')}</Badge>
                                <ChevronRight className="size-4 text-muted-foreground opacity-30" />
                            </div>
                        </div>
                    ))
                ) : <EmptyState icon={Package} message={searchQuery ? "No matching parcels" : "No delivery history"} />}
            </TabsContent>

            <TabsContent value="bookings" className="m-0 space-y-4">
                {bookingsLoading ? <div className="py-20 flex justify-center"><LoadingSpinner /></div> : filteredBookings.length > 0 ? (
                    filteredBookings.map(booking => (
                        <div key={booking.id} onClick={() => handleNavigateToDetail('bus', booking.id)} className="group relative flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-blue-500/30 transition-all shadow-sm cursor-pointer">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <h3 className="text-sm font-black uppercase tracking-tight">Bus Ticket #{booking.id.substring(0,6).toUpperCase()}</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest pt-1">
                                        {booking.departureDate ? format(safeGetDate(booking.departureDate)!, 'PPP') : 'Scheduled'}
                                    </p>
                                </div>
                                <span className="text-lg font-black text-blue-600">₣{(booking.price || 0).toLocaleString()}</span>
                            </div>
                            <div className="relative pl-4 space-y-2">
                                <p className="text-xs font-bold text-muted-foreground truncate">{booking.from} ➞ {booking.to}</p>
                                <p className="text-[10px] font-black uppercase tracking-widest text-foreground">Seat: {booking.seatNumber}</p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-border/10">
                                <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20 text-[9px] font-black uppercase px-2 h-5">{(booking.status || 'LOGGED')}</Badge>
                                <ChevronRight className="size-4 text-muted-foreground opacity-30" />
                            </div>
                        </div>
                    ))
                ) : <EmptyState icon={Bus} message={searchQuery ? "No matching tickets" : "No travel history"} />}
            </TabsContent>

            <TabsContent value="support" className="m-0 space-y-4">
                {ticketsLoading ? <div className="py-20 flex justify-center"><LoadingSpinner /></div> : filteredTickets.length > 0 ? (
                    filteredTickets.map(ticket => (
                        <div key={ticket.id} onClick={() => handleNavigateToDetail('support', ticket.id)} className="group relative flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all active:scale-[0.98] shadow-sm cursor-pointer">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <Badge variant="outline" className="text-[8px] font-black uppercase h-4 px-1.5 border-primary/20 text-primary">#{ticket.id.substring(0,6).toUpperCase()}</Badge>
                                        <span className="text-[10px] font-bold text-muted-foreground uppercase">{safeGetDate(ticket.createdAt) ? format(safeGetDate(ticket.createdAt)!, 'MMM d') : ''}</span>
                                    </div>
                                    <h3 className="text-sm font-black uppercase tracking-tight pt-1 leading-none truncate max-w-[200px]">{ticket.subject}</h3>
                                </div>
                                <Badge variant={ticket.priority === 'urgent' ? 'destructive' : 'secondary'} className="text-[8px] font-black uppercase px-1.5 h-4">{ticket.priority}</Badge>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-border/10">
                                <div className={cn(
                                    "flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest",
                                    ticket.status === 'resolved' ? "text-green-500" : (ticket.status === 'open' ? "text-orange-500" : "text-blue-500")
                                )}>
                                    {ticket.status === 'open' && <span className="size-1.5 rounded-full bg-orange-500 animate-pulse mr-0.5"></span>}
                                    {ticket.status === 'resolved' ? <CheckCircle2 size={10} /> : <AlertCircle size={10} />}
                                    {(ticket.status || 'LOGGED').replace('_', ' ')}
                                </div>
                                <ChevronRight className="size-4 text-muted-foreground opacity-30" />
                            </div>
                        </div>
                    ))
                ) : <EmptyState icon={LifeBuoy} message={searchQuery ? "No matching inquiries" : "No support history"} />}
            </TabsContent>
          </div>
        </Tabs>
      </main>
      <BottomNav />
    </div>
  );
}
