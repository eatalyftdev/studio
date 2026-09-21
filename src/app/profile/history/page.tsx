'use client';

/**
 * @fileOverview Universal Mission Ledger Terminal.
 * Re-engineered with Fluid Grid Geometry and Aspect-Ratio Optimization.
 * Synchronized with the Horizon 2.0 design system for all device verticals.
 */

import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useRouter, usePathname } from 'next/navigation';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
    Car, 
    Utensils, 
    Bus, 
    ArrowLeft, 
    Package, 
    Search, 
    X, 
    MapPin, 
    Receipt, 
    Clock, 
    ArrowRightLeft, 
    ChevronRight, 
    LifeBuoy, 
    AlertCircle, 
    CheckCircle2,
    Activity,
    ShieldCheck,
    Calendar,
    ArrowRight
} from 'lucide-react';
import { format, isValid } from 'date-fns';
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

type PaymentTransaction = {
    id: string;
    userId: string;
    amount?: number;
    totalAmount?: number;
    fee?: number;
    status: string;
    type?: string;
    serviceType?: string;
    details?: string;
    reference?: string;
    method?: string;
    transactionDate?: any;
    updatedAt?: any;
};

const safeGetDate = (date: any): Date | null => {
    if (!date) return null;
    let d: Date;
    if (typeof date.toDate === 'function') d = date.toDate();
    else if (typeof date === 'object' && 'seconds' in date) d = new Date(date.seconds * 1000);
    else d = new Date(date);
    return isValid(d) ? d : null;
}

export default function UnifiedHistoryPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login');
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
    return query(collection(firestore, 'bus'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'support_tickets'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const paymentsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'transactions'), where('userId', '==', user.uid), orderBy('transactionDate', 'desc'));
  }, [firestore, user]);

  const { data: rides, isLoading: ridesLoading } = useCollection<Ride>(ridesQuery);
  const { data: foodOrders, isLoading: ordersLoading } = useCollection<FoodOrder>(foodOrdersQuery);
  const { data: parcels, isLoading: parcelsLoading } = useCollection<Parcel>(parcelsQuery);
  const { data: busBookings, isLoading: bookingsLoading } = useCollection<BusBooking>(busBookingsQuery);
  const { data: tickets, isLoading: ticketsLoading } = useCollection<SupportTicket>(ticketsQuery);
  const { data: payments, isLoading: paymentsLoading } = useCollection<PaymentTransaction>(paymentsQuery);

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

  const filteredPayments = useMemo(() => {
    if (!payments) return [];
    const q = (searchQuery || '').toLowerCase();
    return payments.filter(payment => payment.id !== '_init' && (
      (payment.id || '').toLowerCase().includes(q) ||
      (payment.reference || '').toLowerCase().includes(q) ||
      (payment.status || '').toLowerCase().includes(q) ||
      (payment.details || '').toLowerCase().includes(q) ||
      (payment.serviceType || '').toLowerCase().includes(q)
    ));
  }, [payments, searchQuery]);

  if (isUserLoading || !user) return <LoadingSpinner />;

  const EmptyState = ({ icon: Icon, message }: { icon: any, message: string }) => (
    <div className="flex flex-col items-center justify-center py-32 text-center opacity-30 grayscale animate-in fade-in duration-1000">
        <div className="size-24 rounded-[3rem] bg-secondary flex items-center justify-center mb-8 shadow-inner">
            <Icon size={48} className="text-muted-foreground" />
        </div>
        <p className="text-sm font-black uppercase tracking-[0.4em]">{message}</p>
    </div>
  );

  const handleNavigateToDetail = (type: string, id: string) => {
      if (type === 'support') {
          router.push(`/profile/support/${id}`);
      } else {
          router.push(`/history/${type}/${id}`);
      }
  };

  const getStatusConfig = (status: string) => {
      const s = status ? status.toLowerCase() : 'active';
      if (['completed', 'delivered', 'used', 'paid', 'resolved'].includes(s)) 
          return { color: "text-green-500 border-green-500/20 bg-green-500/5", icon: CheckCircle2 };
      if (['cancelled', 'failed', 'expired', 'urgent'].includes(s)) 
          return { color: "text-primary border-primary/20 bg-primary/5", icon: AlertCircle };
      return { color: "text-orange-500 border-orange-500/20 bg-orange-500/5", icon: Clock, pulse: true };
  };

  return (
    <div className="flex min-h-screen flex-col bg-background font-display transition-all duration-700">
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50">
        <div className="max-w-7xl mx-auto px-6 py-6 md:py-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-95 transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col">
                    <h1 className="text-2xl font-black uppercase tracking-tighter text-foreground">Mission Ledger</h1>
                    <div className="flex items-center gap-2 mt-1">
                        <span className="size-1.5 rounded-full bg-primary animate-pulse"></span>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Verified Ecosystem Audit</p>
                    </div>
                </div>
            </div>

            <div className="relative group flex-1 max-w-xl">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input 
                    className="h-14 pl-14 pr-12 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-1 focus-visible:ring-primary/20 transition-all placeholder:text-muted-foreground/30" 
                    placeholder="Search mission IDs, items, or routes..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-all">
                        <X size={18} />
                    </button>
                )}
            </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10">
        <Tabs defaultValue="rides" className="w-full">
          <div className="sticky top-[144px] md:top-[112px] z-40 bg-background/95 backdrop-blur-sm py-4 -mx-6 px-6 overflow-x-auto no-scrollbar border-b border-border/10 mb-8">
            <TabsList className="inline-flex w-auto min-w-full bg-secondary/30 h-14 p-1.5 rounded-2xl border border-border/50">
                {[
                    { val: 'rides', label: 'Rides', icon: Car },
                    { val: 'orders', label: 'Eatz', icon: Utensils },
                    { val: 'parcels', label: 'Parcels', icon: Package },
                    { val: 'bookings', label: 'Travel', icon: Bus },
                    { val: 'payments', label: 'Payments', icon: Receipt },
                    { val: 'support', label: 'Support', icon: LifeBuoy }
                ].map(tab => (
                    <TabsTrigger key={tab.val} value={tab.val} className="rounded-xl px-8 font-black text-[10px] uppercase tracking-widest gap-2 data-[state=active]:bg-background data-[state=active]:shadow-lg transition-all">
                        <tab.icon size={14} className={cn("transition-colors")} />
                        {tab.label}
                    </TabsTrigger>
                ))}
            </TabsList>
          </div>
          
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-700">
            <TabsContent value="rides" className="m-0">
                {ridesLoading ? <div className="py-32 flex justify-center"><LoadingSpinner /></div> : filteredRides.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredRides.map(ride => (
                            <div key={ride.id} onClick={() => handleNavigateToDetail('ride', ride.id)} className="group relative flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 active:scale-[0.98] shadow-sm hover:shadow-2xl cursor-pointer overflow-hidden">
                                <div className="flex justify-between items-start relative z-10">
                                    <div className="space-y-1">
                                        <Badge variant="outline" className="text-[9px] font-black uppercase tracking-[0.2em] h-5 border-primary/20 text-primary bg-primary/5 px-2">#{ride.id.substring(0,8).toUpperCase()}</Badge>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-2 flex items-center gap-1.5 opacity-60">
                                            <Clock size={10} />
                                            {safeGetDate(ride.createdAt) ? format(safeGetDate(ride.createdAt)!, 'MMM d, p') : 'Verified Node'}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-2xl font-black tracking-tighter text-foreground leading-none">₣{(ride.fare || 0).toLocaleString()}</p>
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-1.5 block opacity-40">Fare Node</span>
                                    </div>
                                </div>
                                <div className="relative pl-4 space-y-4 py-2">
                                    <div className="absolute left-[5px] top-3 bottom-3 w-px border-l-2 border-dashed border-border/50"></div>
                                    <div className="flex items-center gap-4 relative">
                                        <div className="size-2.5 rounded-full bg-border absolute -left-[15px] border-4 border-card"></div>
                                        <p className="text-xs font-bold truncate text-muted-foreground uppercase tracking-tighter">{ride.pickupAddress}</p>
                                    </div>
                                    <div className="flex items-center gap-4 relative">
                                        <div className="size-2.5 rounded-full bg-primary absolute -left-[15px] border-4 border-card shadow-lg shadow-primary/20"></div>
                                        <p className="text-xs font-black truncate text-foreground uppercase tracking-tighter">{ride.dropoffAddress}</p>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between pt-6 mt-2 border-t border-border/10 relative z-10">
                                    <div className={cn("flex items-center gap-2 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-[0.2em]", getStatusConfig(ride.status).color)}>
                                        {getStatusConfig(ride.status).pulse && <span className="size-1 rounded-full bg-current animate-pulse"></span>}
                                        {ride.status.replace('_', ' ')}
                                    </div>
                                    <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                            </div>
                        ))}
                    </div>
                ) : <EmptyState icon={Car} message={searchQuery ? "Matched manifests empty" : "No mobility history"} />}
            </TabsContent>

            <TabsContent value="orders" className="m-0">
                {ordersLoading ? <div className="py-32 flex justify-center"><LoadingSpinner /></div> : filteredOrders.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredOrders.map(order => (
                            <div key={order.id} onClick={() => handleNavigateToDetail('food', order.id)} className="group relative flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-emerald-500/30 transition-all duration-500 active:scale-[0.98] shadow-sm hover:shadow-2xl cursor-pointer overflow-hidden">
                                <div className="flex justify-between items-start relative z-10">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-3">
                                            <div className="size-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 border border-emerald-500/20 group-hover:bg-emerald-500 group-hover:text-white transition-all duration-500 shadow-sm">
                                                <Utensils size={20} />
                                            </div>
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{safeGetDate(order.orderDate) ? format(safeGetDate(order.orderDate)!, 'MMM d, p') : 'Culinary Mission'}</p>
                                        </div>
                                        <h3 className="text-base font-black uppercase tracking-tighter pt-4 leading-tight line-clamp-2 max-w-[200px]">
                                            {order.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'Gourmet Order'}
                                        </h3>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-2xl font-black text-emerald-600 tracking-tighter">₣{(order.totalAmount || 0).toLocaleString()}</p>
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Gross Value</span>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between pt-6 border-t border-border/10 relative z-10">
                                    <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[9px] font-black uppercase px-3 h-6 tracking-widest">
                                        {order.status.replace('_', ' ')}
                                    </Badge>
                                    <div className="flex items-center gap-2 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-emerald-500 transition-all">
                                        <span className="text-[9px] font-black uppercase tracking-widest">View Invoice</span>
                                        <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
                                    </div>
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-emerald-500/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        ))}
                    </div>
                ) : <EmptyState icon={Utensils} message={searchQuery ? "Kitchen matched empty" : "No culinary history"} />}
            </TabsContent>
            
            <TabsContent value="parcels" className="m-0">
                {parcelsLoading ? <div className="py-32 flex justify-center"><LoadingSpinner /></div> : filteredParcels.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredParcels.map(parcel => (
                            <div key={parcel.id} onClick={() => handleNavigateToDetail('parcel', parcel.id)} className="group relative flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-orange-500/30 transition-all duration-500 active:scale-[0.98] shadow-sm hover:shadow-2xl cursor-pointer overflow-hidden">
                                <div className="flex justify-between items-start relative z-10">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 mb-2">
                                            <Badge variant="outline" className="font-mono text-[10px] font-black h-6 border-orange-500/20 text-orange-600 bg-orange-500/5 px-2">#{parcel.trackingId}</Badge>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-60">{safeGetDate(parcel.createdAt) ? format(safeGetDate(parcel.createdAt)!, 'MMM d') : ''}</span>
                                        </div>
                                        <h3 className="text-xl font-black uppercase tracking-tighter text-foreground leading-tight">
                                            Logistics to <br/> {parcel.dropoffLocation.split(',')[0]}
                                        </h3>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-2xl font-black text-orange-600 tracking-tighter leading-none">₣{(parcel.price || 0).toLocaleString()}</p>
                                        <p className="text-[8px] font-black text-muted-foreground uppercase mt-1 opacity-40">Transport</p>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between pt-6 border-t border-border/10 relative z-10">
                                    <div className={cn("flex items-center gap-2 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest", getStatusConfig(parcel.status).color)}>
                                        <Package size={10} />
                                        {parcel.status.replace('_', ' ')}
                                    </div>
                                    <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-orange-500 transition-all group-hover:translate-x-1" />
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-orange-500/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        ))}
                    </div>
                ) : <EmptyState icon={Package} message={searchQuery ? "Logistics matched empty" : "No delivery history"} />}
            </TabsContent>

            <TabsContent value="bookings" className="m-0">
                {bookingsLoading ? <div className="py-32 flex justify-center"><LoadingSpinner /></div> : filteredBookings.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredBookings.map(booking => (
                            <div key={booking.id} onClick={() => handleNavigateToDetail('bus', booking.id)} className="group relative flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-blue-500/30 transition-all duration-500 active:scale-[0.98] shadow-sm hover:shadow-2xl cursor-pointer overflow-hidden">
                                <div className="flex justify-between items-start relative z-10">
                                    <div className="space-y-1">
                                        <h3 className="text-xl font-black uppercase tracking-tighter leading-none">Travey Mission</h3>
                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-2 flex items-center gap-1.5 opacity-60">
                                            <Calendar size={10} className="text-blue-500" />
                                            {booking.departureDate ? format(safeGetDate(booking.departureDate)!, 'MMMM dd, yyyy') : 'Departure Pending'}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-2xl font-black text-blue-600 tracking-tighter">₣{(booking.price || 0).toLocaleString()}</span>
                                        <p className="text-[8px] font-black text-muted-foreground uppercase mt-1 opacity-40">Ticket Fare</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4 bg-secondary/30 p-4 rounded-2xl border border-border/50 relative z-10 group-hover:bg-secondary/50 transition-all">
                                    <span className="text-[10px] font-black uppercase text-foreground">{booking.from.split(' ')[0]}</span>
                                    <ArrowRight size={12} className="text-primary opacity-40" />
                                    <span className="text-[10px] font-black uppercase text-foreground">{booking.to.split(' ')[0]}</span>
                                    <Badge className="ml-auto bg-blue-500/10 text-blue-600 border-blue-500/20 text-[8px] font-black uppercase h-5">SEAT {booking.seatNumber}</Badge>
                                </div>
                                <div className="flex items-center justify-between pt-2 relative z-10">
                                    <Badge variant="secondary" className="text-[9px] font-black uppercase px-3 h-6 tracking-[0.2em]">{booking.status}</Badge>
                                    <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-blue-500 transition-all group-hover:translate-x-1" />
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-blue-500/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        ))}
                    </div>
                ) : <EmptyState icon={Bus} message={searchQuery ? "Corridor matched empty" : "No travel history"} />}
            </TabsContent>

            <TabsContent value="payments" className="m-0">
                {paymentsLoading ? <div className="py-32 flex justify-center"><LoadingSpinner /></div> : filteredPayments.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredPayments.map(payment => {
                            const statusConfig = getStatusConfig(payment.status);
                            const StatusIcon = statusConfig.icon;
                            const normalizedStatus = (payment.status || 'processing').replace('_', ' ');
                            const isSuccess = ['completed', 'success', 'successful', 'paid'].includes(normalizedStatus.toLowerCase());
                            return (
                                <div key={payment.id} onClick={() => handleNavigateToDetail('transaction', payment.id)} role="link" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') handleNavigateToDetail('transaction', payment.id); }} className="group relative flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 shadow-sm hover:shadow-2xl overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                                    <div className="flex justify-between items-start relative z-10">
                                        <div className="space-y-2 min-w-0">
                                            <div className="flex items-center gap-3">
                                                <div className={cn("size-10 rounded-xl flex items-center justify-center border shadow-sm", isSuccess ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-primary/10 text-primary border-primary/20")}>
                                                    <Receipt size={20} />
                                                </div>
                                                <Badge variant="outline" className="font-mono text-[9px] font-black h-5 border-primary/20 text-primary bg-primary/5 px-2 truncate max-w-[150px]">#{(payment.reference || payment.id).slice(0, 12).toUpperCase()}</Badge>
                                            </div>
                                            <h3 className="text-base font-black uppercase tracking-tighter truncate">{payment.details || payment.serviceType || 'Payment transaction'}</h3>
                                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5 opacity-60"><Clock size={10} />{safeGetDate(payment.transactionDate || payment.updatedAt) ? format(safeGetDate(payment.transactionDate || payment.updatedAt)!, 'MMM d, p') : 'Pending'}</p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-2xl font-black tracking-tighter">₣{(payment.totalAmount || payment.amount || 0).toLocaleString()}</p>
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">XAF</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between pt-6 border-t border-border/10 relative z-10">
                                        <div className={cn("flex items-center gap-2 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-[0.2em]", statusConfig.color)}>
                                            {statusConfig.pulse && <span className="size-1 rounded-full bg-current animate-pulse" />}
                                            <StatusIcon size={11} />
                                            {normalizedStatus}
                                        </div>
                                        <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">{payment.method || payment.type || 'Gateway'}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : <EmptyState icon={Receipt} message={searchQuery ? "Payment ledger matched empty" : "No payment history"} />}
            </TabsContent>

            <TabsContent value="support" className="m-0">
                {ticketsLoading ? <div className="py-32 flex justify-center"><LoadingSpinner /></div> : filteredTickets.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredTickets.map(ticket => (
                            <div key={ticket.id} onClick={() => handleNavigateToDetail('support', ticket.id)} className="group relative flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 active:scale-[0.98] shadow-sm hover:shadow-2xl cursor-pointer overflow-hidden">
                                <div className="flex justify-between items-start relative z-10">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-3">
                                            <Badge variant="outline" className="text-[9px] font-black uppercase h-5 px-2 border-primary/20 text-primary bg-primary/5">#{ticket.id.substring(0,6).toUpperCase()}</Badge>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-60">{safeGetDate(ticket.createdAt) ? format(safeGetDate(ticket.createdAt)!, 'MMM d, p') : ''}</span>
                                        </div>
                                        <h3 className="text-xl font-black uppercase tracking-tighter pt-4 leading-tight truncate max-w-[280px]">{ticket.subject}</h3>
                                    </div>
                                    <Badge variant={ticket.priority === 'urgent' ? 'destructive' : 'secondary'} className="text-[9px] font-black uppercase px-2.5 h-6 tracking-widest shadow-sm">{ticket.priority}</Badge>
                                </div>
                                <div className="flex items-center justify-between pt-6 border-t border-border/10 relative z-10">
                                    <div className={cn("flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em]", getStatusConfig(ticket.status).color)}>
                                        {ticket.status === 'open' && <span className="size-1.5 rounded-full bg-orange-500 animate-pulse"></span>}
                                        {getStatusConfig(ticket.status).icon === CheckCircle2 ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                                        {(ticket.status || 'LOGGED').replace('_', ' ')}
                                    </div>
                                    <div className="flex items-center gap-2 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary transition-all">
                                        <span className="text-[9px] font-black uppercase tracking-widest">Connect to Pilot</span>
                                        <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
                                    </div>
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        ))}
                    </div>
                ) : <EmptyState icon={LifeBuoy} message={searchQuery ? "Support matched empty" : "No inquiry history"} />}
            </TabsContent>
          </div>
        </Tabs>

        <div className="mt-20 pt-10 border-t border-border/50 flex flex-col items-center gap-6 opacity-40 group">
            <ShieldCheck size={32} className="text-primary transition-transform group-hover:scale-110 duration-700" />
            <div className="text-center space-y-1">
                <p className="text-[10px] font-black uppercase tracking-[0.4em] text-foreground">Secure Audit Node Active</p>
                <p className="text-[8px] font-bold uppercase tracking-widest text-muted-foreground">End-to-End Encrypted Mission Ledger AM-04-CM</p>
            </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
