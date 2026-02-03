'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useUser, useCollection, useFirestore, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy, onSnapshot } from 'firebase/firestore';
import { getDatabase, ref, onChildAdded, off, remove } from 'firebase/database';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { User, MoreVertical, Bell, BellRing, CheckCircle, Package, Truck, Clock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { cn } from '@/lib/utils';

type Order = {
  id: string;
  userId: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  items?: { name: string; quantity: number }[];
  customerName?: string;
  orderDate: { toDate: () => Date };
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
        pending: 'Accept Order',
        preparing: 'Mark as Ready',
        ready: 'Out for Delivery',
    }

    const nextStatus = nextStatusMap[order.status];
    const actionText = nextActionText[order.status];
    
    const statusConfig = {
        pending: { color: 'bg-yellow-500/10 text-yellow-500', icon: Clock },
        preparing: { color: 'bg-blue-500/10 text-blue-500', icon: BellRing },
        ready: { color: 'bg-purple-500/10 text-purple-500', icon: CheckCircle },
        out_for_delivery: { color: 'bg-orange-500/10 text-orange-500', icon: Truck },
        delivered: { color: 'bg-green-500/10 text-green-500', icon: Package },
        cancelled: { color: 'bg-destructive/10 text-destructive', icon: MoreVertical },
    }

    const StatusIcon = statusConfig[order.status]?.icon || Clock;

    return (
        <Card className="overflow-hidden border-border/50 hover:shadow-md transition-shadow">
            <CardHeader className="pb-3 border-b border-border/10 bg-secondary/30">
                <div className="flex justify-between items-center">
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-muted-foreground uppercase">Order #{order.id.substring(0, 6)}</span>
                            <div className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest flex items-center gap-1", statusConfig[order.status]?.color)}>
                                <StatusIcon size={10} />
                                {order.status.replace('_', ' ')}
                            </div>
                        </div>
                        <CardTitle className="text-lg flex items-center gap-2 pt-1 font-bold">
                            <User className="h-4 w-4 text-primary"/> {customerName}
                        </CardTitle>
                    </div>
                    <div className="text-right">
                        <p className="text-primary font-black text-xl">₣{typeof order.totalAmount === 'number' ? order.totalAmount.toLocaleString() : '0.00'}</p>
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Revenue</p>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex-1">
                    <p className="text-sm font-medium text-foreground leading-relaxed">
                        {order.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'No items listed'}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-2 font-medium">
                        Placed {order.orderDate ? order.orderDate.toDate().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : 'Recently'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    {nextStatus && actionText && (
                        <Button size="sm" className="h-10 px-4 font-bold shadow-md shadow-primary/10" onClick={() => onStatusChange(order.id, nextStatus)}>
                            {actionText}
                        </Button>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="outline" className="h-10 w-10">
                                <MoreVertical size={18} />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'pending')} className="gap-2"><Clock size={14}/> Mark as Pending</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'preparing')} className="gap-2"><BellRing size={14}/> Mark as Preparing</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'ready')} className="gap-2"><CheckCircle size={14}/> Mark as Ready</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'out_for_delivery')} className="gap-2"><Truck size={14}/> Out for Delivery</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'delivered')} className="gap-2 text-green-500"><Package size={14}/> Mark as Delivered</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'cancelled')} className="gap-2 text-destructive"><MoreVertical size={14}/> Cancel Order</DropdownMenuItem>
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

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [user, firestore]);

    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);

    // NON-STOP LISTENER for RTDB (Instant Alerts)
    useEffect(() => {
        if (!user || !firebaseApp) return;

        const rtdb = getDatabase(firebaseApp);
        const pendingOrdersRef = ref(rtdb, `pending_orders/${user.uid}`);

        const listener = onChildAdded(pendingOrdersRef, (snapshot) => {
            const newOrder = snapshot.val();
            
            // Trigger visual and audio alert
            toast({
                title: "🔔 NEW ORDER RECEIVED!",
                description: `New order from ${newOrder.customerName || 'Customer'} for ₣${newOrder.totalAmount}.`,
                variant: "default",
            });

            const audio = new Audio('/notification.mp3');
            audio.play().catch(e => console.warn("Auto-play blocked by browser", e));

            // Once notified, we can optionally remove it from RTDB since the Dashboard is open
            // and the Firestore listener will pick it up permanently.
            // Or we keep it until the vendor clicks "Accept" in the UI.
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
            
            // If the order is moved out of 'pending', clean up RTDB alert
            if (status !== 'pending') {
                const rtdb = getDatabase(firebaseApp);
                await remove(ref(rtdb, `pending_orders/${user.uid}/${orderId}`));
            }

            toast({
                title: "Status Updated",
                description: `Order #${orderId.substring(0,6)} is now ${status.replace('_', ' ')}.`,
            });
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: "Update Failed",
                description: error.message
            })
        }
    };

    if (isUserLoading || areOrdersLoading) {
        return <LoadingSpinner />;
    }

    if (!user) {
        router.push('/vendor/login');
        return <LoadingSpinner />;
    }

    return (
        <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 bg-background-light dark:bg-background-dark min-h-screen">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Live Orders</h2>
                    <p className="text-sm text-muted-foreground font-medium">Manage your restaurant workflow in real-time.</p>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold animate-pulse">
                    <div className="size-2 rounded-full bg-green-500"></div>
                    SYSTEM LIVE
                </div>
            </div>

            <Tabs defaultValue="active" className="w-full">
                <TabsList className="grid w-full grid-cols-2 bg-secondary/50 h-12 p-1 rounded-xl">
                    <TabsTrigger value="active" className="rounded-lg font-bold">Active Kitchen ({activeOrders.length})</TabsTrigger>
                    <TabsTrigger value="history" className="rounded-lg font-bold">Order History</TabsTrigger>
                </TabsList>
                <TabsContent value="active" className="mt-6 space-y-4">
                    {activeOrders.length > 0 ? (
                        activeOrders.map(order => (
                            <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />
                        ))
                    ) : (
                        <Card className="flex flex-col items-center justify-center p-16 border-dashed bg-transparent">
                             <div className="size-16 rounded-full bg-secondary flex items-center justify-center mb-4 text-muted-foreground">
                                <Bell className="size-8" />
                             </div>
                             <CardTitle className="text-xl font-bold">Kitchen is Quiet</CardTitle>
                             <CardDescription className="mt-2 text-center max-w-xs">New orders from customers will appear here with an instant audio alert.</CardDescription>
                        </Card>
                    )}
                </TabsContent>
                <TabsContent value="history" className="mt-6 space-y-4">
                    {pastOrders.length > 0 ? (
                        pastOrders.map(order => (
                            <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />
                        ))
                    ) : (
                         <Card className="flex flex-col items-center justify-center p-16 border-dashed bg-transparent">
                             <CardTitle>No Historical Data</CardTitle>
                             <CardDescription className="mt-2 text-center">Completed or cancelled orders will be shown here for your records.</CardDescription>
                        </Card>
                    )}
                </TabsContent>
            </Tabs>
        </div>
    )
}
