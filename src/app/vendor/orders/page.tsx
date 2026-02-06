'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useUser, useCollection, useFirestore, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy } from 'firebase/firestore';
import { getDatabase, ref, onChildAdded, off, remove } from 'firebase/database';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { User, MoreVertical, Bell, BellRing, CheckCircle, Package, Truck, Clock, Activity, Receipt, ArrowRight, Volume2, VolumeX } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type Order = {
  id: string;
  userId: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  items?: { name: string; quantity: number }[];
  customerName?: string;
  orderDate: any;
};

const OrderCard = ({ order, onStatusChange }: { order: Order, onStatusChange: (orderId: string, status: Order['status']) => void }) => {
    const firestore = useFirestore();
    const [customerName, setCustomerName] = useState(order.customerName || 'Customer');

    useEffect(() => {
        if (!firestore || !order.userId || order.customerName) return;

        const fetchUserName = async () => {
            const userRef = doc(firestore, 'users', order.userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setCustomerName(userData.firstName || 'Customer');
            }
        };

        fetchUserName();
    }, [firestore, order.userId, order.customerName]);
    
    const nextStatusMap: Record<string, Order['status']> = {
        pending: 'preparing',
        preparing: 'ready',
        ready: 'out_for_delivery',
    };

    const nextActionText: Record<string, string> = {
        pending: 'ACCEPT ORDER',
        preparing: 'MARK READY',
        ready: 'DISPATCH',
    }

    const nextStatus = nextStatusMap[order.status];
    const actionText = nextActionText[order.status];
    
    const statusConfig = {
        pending: { color: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20', icon: Clock, pulse: true },
        preparing: { color: 'bg-blue-500/10 text-blue-500 border-blue-500/20', icon: BellRing, pulse: true },
        ready: { color: 'bg-purple-500/10 text-purple-500 border-purple-500/20', icon: CheckCircle },
        out_for_delivery: { color: 'bg-orange-500/10 text-orange-500 border-orange-500/20', icon: Truck },
        delivered: { color: 'bg-green-500/10 text-green-500 border-green-500/20', icon: Package },
        cancelled: { color: 'bg-destructive/10 text-destructive border-destructive/20', icon: MoreVertical },
    }

    const StatusIcon = statusConfig[order.status]?.icon || Clock;
    const dateVal = order.orderDate?.toDate ? order.orderDate.toDate() : (order.orderDate?.seconds ? new Date(order.orderDate.seconds * 1000) : new Date());

    return (
        <Card className="overflow-hidden border-border/50 hover:border-primary/30 transition-all duration-700 bg-card rounded-[2rem] shadow-sm">
            <CardHeader className="pb-4 border-b border-border/10 bg-secondary/30">
                <div className="flex justify-between items-start">
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-black text-muted-foreground uppercase tracking-widest">ID: #{order.id.substring(0, 8).toUpperCase()}</span>
                            <div className={cn("px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 border", statusConfig[order.status]?.color)}>
                                {statusConfig[order.status]?.pulse && <span className="size-1 rounded-full bg-current animate-pulse"></span>}
                                <StatusIcon size={10} />
                                {order.status.replace('_', ' ')}
                            </div>
                        </div>
                        <CardTitle className="text-xl flex items-center gap-2 font-black uppercase tracking-tighter text-foreground">
                            <User className="size-5 text-primary shrink-0"/> {customerName}
                        </CardTitle>
                    </div>
                    <div className="text-right">
                        <p className="text-primary font-black text-2xl tracking-tighter leading-none">₣{order.totalAmount.toLocaleString()}</p>
                        <p className="text-[9px] text-muted-foreground font-black uppercase tracking-[0.2em] mt-1 opacity-60">Settlement</p>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex-1 space-y-4">
                    <div className="bg-secondary/20 rounded-2xl p-4 border border-border/50">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Order Contents</p>
                        <div className="space-y-2">
                            {order.items?.map((item, i) => (
                                <div key={i} className="flex justify-between items-center text-sm font-bold text-foreground">
                                    <span>{item.quantity}x {item.name}</span>
                                    <span className="text-[10px] text-muted-foreground uppercase">Unit Verified</span>
                                </div>
                            )) || <p className="text-xs font-medium text-muted-foreground">Standard Culinary Hub Service</p>}
                        </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest flex items-center gap-2">
                        <Clock size={12} className="text-primary" />
                        Placed {format(dateVal, 'p')} • Horizon Hub AM-04
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    {nextStatus && actionText && (
                        <Button className="h-14 px-8 font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 gap-2 group transition-all active:scale-[0.98]" onClick={() => onStatusChange(order.id, nextStatus)}>
                            {actionText}
                            <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                        </Button>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="outline" className="h-14 w-14 rounded-2xl border-border/50 hover:bg-secondary">
                                <MoreVertical size={20} />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-xl">
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'pending')} className="gap-2 py-3 text-xs font-bold uppercase tracking-widest"><Clock size={14}/> Reset to Pending</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'preparing')} className="gap-2 py-3 text-xs font-bold uppercase tracking-widest"><BellRing size={14}/> Set Preparing</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'ready')} className="gap-2 py-3 text-xs font-bold uppercase tracking-widest"><CheckCircle size={14}/> Set Ready</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'out_for_delivery')} className="gap-2 py-3 text-xs font-bold uppercase tracking-widest text-primary font-black"><Truck size={14}/> Dispatch Driver</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'delivered')} className="gap-2 py-3 text-xs font-bold uppercase tracking-widest text-green-500 font-black"><Package size={14}/> Mark Delivered</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'cancelled')} className="gap-2 py-3 text-xs font-bold uppercase tracking-widest text-destructive font-black"><MoreVertical size={14}/> Terminate Order</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </CardContent>
        </Card>
    );
};

export default function VendorOrdersPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const firebaseApp = useFirebaseApp();
    const router = useRouter();
    const { toast } = useToast();
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [isMuted, setIsMuted] = useState(false);

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [user, firestore]);

    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);

    const pendingOrdersCount = useMemo(() => {
        return orders?.filter(o => o.status === 'pending').length || 0;
    }, [orders]);

    useEffect(() => {
        if (pendingOrdersCount > 0 && !isMuted) {
            const playSound = () => {
                if (!audioRef.current) {
                    audioRef.current = new Audio('/notification.mp3');
                }
                audioRef.current.play().catch(e => console.warn("Auto-play blocked", e));
            };

            // Immediate play
            playSound();

            // Repeating interval every 5 seconds
            const interval = setInterval(playSound, 5000);
            return () => clearInterval(interval);
        }
    }, [pendingOrdersCount, isMuted]);

    useEffect(() => {
        if (!user || !firebaseApp) return;

        const rtdb = getDatabase(firebaseApp);
        const pendingOrdersRef = ref(rtdb, `pending_orders/${user.uid}`);

        const listener = onChildAdded(pendingOrdersRef, (snapshot) => {
            const newOrder = snapshot.val();
            toast({
                title: "🔔 NEW ORDER RECEIVED!",
                description: `New order from ${newOrder.customerName || 'Customer'} for ₣${newOrder.totalAmount}.`,
                variant: "default",
            });
        });

        return () => off(pendingOrdersRef, 'child_added', listener);
    }, [user, firebaseApp, toast]);

     const { activeOrders, pastOrders } = useMemo(() => {
        const active = ['pending', 'preparing', 'ready', 'out_for_delivery'];
        return {
            activeOrders: orders?.filter(o => o.id !== '_init' && active.includes(o.status)) || [],
            pastOrders: orders?.filter(o => o.id !== '_init' && !active.includes(o.status)) || [],
        };
    }, [orders]);

    const handleStatusChange = async (orderId: string, status: Order['status']) => {
        if (!user || !firestore || !firebaseApp) return;
        const orderRef = doc(firestore, 'vendors', user.uid, 'food_orders', orderId);
        
        try {
            updateDocumentNonBlocking(orderRef, { status });
            if (status !== 'pending') {
                const rtdb = getDatabase(firebaseApp);
                await remove(ref(rtdb, `pending_orders/${user.uid}/${orderId}`));
            }
            toast({ title: "Intelligence Synced", description: `Order status: ${status.replace('_', ' ')}.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failed", description: error.message });
        }
    };

    if (isUserLoading || areOrdersLoading) return <LoadingSpinner />;
    if (!user) { router.push('/vendor/login'); return <LoadingSpinner />; }

    return (
        <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 bg-background animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-lg shadow-primary/5 border border-primary/20">
                        <Activity size={28} className={cn(pendingOrdersCount > 0 && "animate-pulse")} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground leading-none">Live Kitchen</h2>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-2">Operational Node AM-04</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button 
                        variant="outline" 
                        size="icon" 
                        onClick={() => setIsMuted(!isMuted)}
                        className={cn(
                            "rounded-2xl border-border/50 h-12 w-12",
                            pendingOrdersCount > 0 && !isMuted ? "bg-primary text-white border-primary animate-bounce" : "bg-secondary/50"
                        )}
                    >
                        {isMuted ? <VolumeX size={20}/> : <Volume2 size={20} />}
                    </Button>
                    <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-green-500/5 border border-green-500/20 text-green-500 text-[10px] font-black uppercase tracking-widest animate-pulse shadow-sm h-12">
                        <div className="size-2 bg-green-500 rounded-full"></div>
                        System Ready
                    </div>
                </div>
            </div>

            <Tabs defaultValue="active" className="w-full">
                <TabsList className="grid w-full grid-cols-2 bg-secondary/30 h-14 p-1.5 rounded-[1.5rem] border border-border/50">
                    <TabsTrigger value="active" className="rounded-xl font-black text-[10px] uppercase tracking-widest data-[state=active]:shadow-lg">Active Orders ({activeOrders.length})</TabsTrigger>
                    <TabsTrigger value="history" className="rounded-xl font-black text-[10px] uppercase tracking-widest data-[state=active]:shadow-lg">Archive Log</TabsTrigger>
                </TabsList>
                <TabsContent value="active" className="mt-8 space-y-6">
                    {activeOrders.length > 0 ? (
                        activeOrders.map(order => <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />)
                    ) : (
                        <div className="flex flex-col items-center justify-center p-20 border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10">
                             <div className="size-20 rounded-[2rem] bg-secondary flex items-center justify-center mb-6 opacity-30 grayscale">
                                <Receipt size={40} />
                             </div>
                             <h3 className="text-xl font-black uppercase tracking-tighter">Kitchen Quiescent</h3>
                             <p className="mt-2 text-xs font-bold text-muted-foreground uppercase tracking-widest text-center max-w-[250px] opacity-60">Waiting for incoming culinary missions...</p>
                        </div>
                    )}
                </TabsContent>
                <TabsContent value="history" className="mt-8 space-y-6">
                    {pastOrders.length > 0 ? (
                        pastOrders.map(order => <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />)
                    ) : (
                         <div className="flex flex-col items-center justify-center p-20 border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 grayscale opacity-30">
                             <h3 className="text-xl font-black uppercase tracking-tighter">History Empty</h3>
                        </div>
                    )}
                </TabsContent>
            </Tabs>
        </div>
    )
}