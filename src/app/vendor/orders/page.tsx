'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { User, MoreVertical } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';

type Order = {
  id: string;
  userId: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  items?: { name: string; quantity: number }[];
  customerName?: string; // Assume we'll fetch this
};

const OrderCard = ({ order, onStatusChange }: { order: Order, onStatusChange: (orderId: string, status: Order['status']) => void }) => {
    const firestore = useFirestore();
    const [customerName, setCustomerName] = useState('Customer');

    useEffect(() => {
        if (!firestore || !order.userId) return;

        const fetchUserName = async () => {
            const userRef = doc(firestore, 'users', order.userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setCustomerName(userData.firstName || 'Customer');
            }
        };

        fetchUserName();
    }, [firestore, order.userId]);
    
    const nextStatusMap: Record<string, Order['status']> = {
        pending: 'preparing',
        preparing: 'ready',
        ready: 'out_for_delivery',
    };

    const nextActionText: Record<string, string> = {
        pending: 'Accept Order',
        preparing: 'Mark as Ready',
        ready: 'Mark as Picked Up',
    }

    const nextStatus = nextStatusMap[order.status];
    const actionText = nextActionText[order.status];
    
    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base flex justify-between items-center">
                    <span>Order #{order.id.substring(0, 6)}</span>
                    <span className="text-primary font-bold">₣{typeof order.totalAmount === 'number' ? order.totalAmount.toFixed(2) : '0.00'}</span>
                </CardTitle>
                <CardDescription className="flex items-center gap-2 pt-1">
                    <User className="h-4 w-4"/> {customerName}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">{order.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'No items listed'}</p>
                <div className="flex items-center gap-2">
                    {nextStatus && actionText && (
                        <Button size="sm" variant="secondary" onClick={() => onStatusChange(order.id, nextStatus)}>
                            {actionText}
                        </Button>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-8 w-8">
                                <MoreVertical />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'pending')}>Mark as Pending</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'preparing')}>Mark as Preparing</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'ready')}>Mark as Ready</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'out_for_delivery')}>Mark as Picked Up</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'delivered')} className="text-green-500">Mark as Delivered</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onStatusChange(order.id, 'cancelled')} className="text-destructive">Cancel Order</DropdownMenuItem>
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
    const router = useRouter();
    const { toast } = useToast();

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [user, firestore]);

    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);

     const { activeOrders, pastOrders } = useMemo(() => {
        const active = ['pending', 'preparing', 'ready', 'out_for_delivery'];
        return {
            activeOrders: orders?.filter(o => o.id !== '_init' && active.includes(o.status)) || [],
            pastOrders: orders?.filter(o => o.id !== '_init' && !active.includes(o.status)) || [],
        };
    }, [orders]);

    const handleStatusChange = (orderId: string, status: Order['status']) => {
        if (!user || !firestore) return;
        const orderRef = doc(firestore, 'vendors', user.uid, 'food_orders', orderId);
        setDocumentNonBlocking(orderRef, { status }, { merge: true });
        toast({
            title: "Order Status Updated",
            description: `Order #${orderId.substring(0,6)} is now ${status}.`,
        });
    };

    if (isUserLoading || areOrdersLoading) {
        return <LoadingSpinner />;
    }

    if (!user) {
        router.push('/vendor/login');
        return <LoadingSpinner />;
    }

    return (
        <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
            <h2 className="text-3xl font-bold tracking-tight">Order Management</h2>
            <Tabs defaultValue="active">
                <TabsList>
                    <TabsTrigger value="active">Active Orders ({activeOrders.length})</TabsTrigger>
                    <TabsTrigger value="history">Order History</TabsTrigger>
                </TabsList>
                <TabsContent value="active" className="mt-6">
                    {activeOrders.length > 0 ? (
                        <div className="space-y-4">
                            {activeOrders.map(order => (
                                <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />
                            ))}
                        </div>
                    ) : (
                        <Card className="flex flex-col items-center justify-center p-12 border-dashed">
                             <CardTitle>No Active Orders</CardTitle>
                             <CardDescription className="mt-2">New orders from customers will appear here.</CardDescription>
                        </Card>
                    )}
                </TabsContent>
                <TabsContent value="history" className="mt-6">
                    {pastOrders.length > 0 ? (
                         <div className="space-y-4">
                            {pastOrders.map(order => (
                                <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />
                            ))}
                        </div>
                    ) : (
                         <Card className="flex flex-col items-center justify-center p-12 border-dashed">
                             <CardTitle>No Order History</CardTitle>
                             <CardDescription className="mt-2">Completed or cancelled orders will be shown here.</CardDescription>
                        </Card>
                    )}
                </TabsContent>
            </Tabs>
        </div>
    )
}
