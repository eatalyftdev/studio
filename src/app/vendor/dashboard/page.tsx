'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, AreaChart, Area, CartesianGrid } from 'recharts';
import {
  Receipt,
  Utensils,
  Star,
  TrendingUp,
  Plus,
  Menu,
  MoreVertical,
  Edit,
  EyeOff,
  CloudUpload,
  DollarSign,
  ShoppingCart,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, collectionGroup, orderBy, addDoc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import LoadingSpinner from '@/components/loading-spinner';
import { Progress } from '@/components/ui/progress';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { setDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import { format, subDays, startOfMonth, endOfMonth, getDay, isWithinInterval } from 'date-fns';


type Vendor = {
  id: string;
  name: string;
  isOpen: boolean;
};

type Order = {
  id: string;
  userId: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  items?: { name: string; quantity: number }[];
  customerName?: string; // Assume we'll fetch this
  orderDate: {
    toDate: () => Date;
  };
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    createdAt?: { toDate: () => Date };
    userAvatar?: string;
    item?: string;
    isReply?: boolean;
    replyContent?: string;
};

type MenuItem = {
    id: string;
    name: string;
    category: string;
    price: number;
    inStock: boolean;
    imageUrl?: string;
    description: string;
}

const menuItemSchema = z.object({
  name: z.string().min(1, "Item name is required"),
  price: z.coerce.number().min(0, "Price must be a positive number"),
  category: z.string().min(1, "Category is required"),
  description: z.string().optional(),
  inStock: z.boolean().default(true),
});

type MenuItemFormValue = z.infer<typeof menuItemSchema>;

const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
    <div className="flex items-center gap-2 text-xs text-white/60">
      <span className="w-2 font-bold">{rating}</span>
      <Progress value={percentage} indicatorClassName={
        percentage > 80 ? 'bg-green-500' :
        percentage > 60 ? 'bg-green-400' :
        percentage > 40 ? 'bg-yellow-500' :
        percentage > 20 ? 'bg-orange-500' :
        'bg-red-500'
      } className="h-1.5 flex-1 bg-white/10" />
    </div>
);

function AddMenuItemForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const form = useForm<MenuItemFormValue>({
        resolver: zodResolver(menuItemSchema),
        defaultValues: {
            name: '',
            price: 0,
            category: 'Main Course',
            description: '',
            inStock: true,
        }
    });

    const onSubmit = async (data: MenuItemFormValue) => {
        if (!user || !firestore) return;
        setIsSubmitting(true);
        try {
            const menuCollectionRef = collection(firestore, `vendors/${user.uid}/menu`);
            addDocumentNonBlocking(menuCollectionRef, data).then(docRef => {
                 setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            });
            toast({ title: "Menu Item Added", description: `${data.name} has been added to your menu.` });
            form.reset();
            onFormSubmit(); // Close dialog on success
        } catch (error) {
            console.error("Error adding menu item:", error);
            toast({ title: "Error", description: "Could not add menu item.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    return (
       <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 font-body">
            <div className="relative w-full h-32 border-2 border-dashed border-white/10 rounded-lg flex flex-col items-center justify-center bg-white/5 hover:bg-white/10 hover:border-primary/50 transition-all cursor-pointer group">
                <CloudUpload className="text-white/30 text-3xl mb-1 group-hover:text-primary transition-colors" />
                <p className="text-xs text-white/50 font-medium">Tap to upload image</p>
                <input accept="image/*" className="absolute inset-0 opacity-0 cursor-pointer" type="file" disabled />
            </div>
            <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1">
                    <Label className="text-[10px] uppercase font-bold text-[#cb9090] tracking-wider">Item Name</Label>
                    <Input className="w-full bg-background-dark border border-white/10 rounded-lg p-2.5 text-sm text-white placeholder-white/20 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all" placeholder="e.g. Truffle Pasta" {...form.register("name")} />
                    {form.formState.errors.name && <p className="text-destructive text-xs mt-1">{form.formState.errors.name.message}</p>}
                </div>
                <div className="space-y-1 relative">
                    <Label className="text-[10px] uppercase font-bold text-[#cb9090] tracking-wider">Price</Label>
                    <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 font-sans">₣</span>
                        <Input className="w-full bg-background-dark border border-white/10 rounded-lg p-2.5 pl-7 text-sm text-white placeholder-white/20 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all" placeholder="0.00" type="number" step="0.01" {...form.register("price")} />
                    </div>
                     {form.formState.errors.price && <p className="text-destructive text-xs mt-1">{form.formState.errors.price.message}</p>}
                </div>
            </div>
            <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-[#cb9090] tracking-wider">Category</Label>
                <Controller
                    name="category"
                    control={form.control}
                    render={({ field }) => (
                         <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <SelectTrigger className="w-full bg-background-dark border border-white/10 rounded-lg p-2.5 text-sm text-white appearance-none focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all">
                                <SelectValue placeholder="Select a category" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="Main Course">Main Course</SelectItem>
                                <SelectItem value="Starters">Starters</SelectItem>
                                <SelectItem value="Dessert">Dessert</SelectItem>
                                <SelectItem value="Beverages">Beverages</SelectItem>
                            </SelectContent>
                        </Select>
                    )}
                />
                 {form.formState.errors.category && <p className="text-destructive text-xs mt-1">{form.formState.errors.category.message}</p>}
            </div>
             <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-[#cb9090] tracking-wider">Description</Label>
                <Textarea className="w-full bg-background-dark border border-white/10 rounded-lg p-2.5 text-sm text-white placeholder-white/20 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all resize-none" placeholder="Describe ingredients and taste..." rows={2} {...form.register("description")} />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/5">
                <div className="flex items-center gap-3">
                    <Switch id="inStock" checked={form.watch('inStock')} onCheckedChange={(checked) => form.setValue('inStock', checked)} />
                    <Label htmlFor="inStock" className="text-sm font-medium text-white">In Stock</Label>
                </div>
                <Button type="submit" className="bg-primary hover:bg-red-600 text-white px-6 py-2 rounded-lg text-sm font-bold uppercase tracking-wider shadow-[0_4px_10px_rgba(242,13,13,0.3)] transition-all" disabled={isSubmitting}>
                   {isSubmitting ? 'Saving...' : 'Save Item'}
                </Button>
            </div>
        </form>
    )
}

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
        <Card className="bg-surface-dark p-4 border border-white/5">
            <div className="flex justify-between items-start">
                <div>
                    <p className="font-bold text-white">Order #{order.id.substring(0, 6)}</p>
                    <p className="text-xs text-white/60">{order.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'No items listed'}</p>
                </div>
                <span className="text-sm font-bold text-primary">₣{typeof order.totalAmount === 'number' ? order.totalAmount.toFixed(2) : '0.00'}</span>
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/10">
                <div className="flex items-center gap-2">
                    <User className="text-white/60 text-sm"/>
                    <span className="text-xs text-white/80">{customerName}</span>
                </div>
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
            </div>
        </Card>
    );
};

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;


export default function VendorDashboardPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);

    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'food_orders'), orderBy('orderDate', 'desc'));
    }, [user, firestore]);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'reviews'), orderBy('createdAt', 'desc'));
    }, [user, firestore]);

    const menuQuery = useMemoFirebase(() => {
         if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'menu'));
    }, [user, firestore]);
    
    const { data: vendor, isLoading: isVendorLoading } = useDoc<Vendor>(vendorRef);
    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);
    const { data: menuItems, isLoading: areMenuItemsLoading } = useCollection<MenuItem>(menuQuery);

    const { totalRevenue, revenueGrowth, totalOrders, chartData } = useMemo(() => {
        if (!orders) {
            return { totalRevenue: 0, revenueGrowth: 0, totalOrders: 0, chartData: [] };
        }

        const now = new Date();
        const startOfCurrentMonth = startOfMonth(now);
        const endOfCurrentMonth = endOfMonth(now);
        const startOfPreviousMonth = startOfMonth(subDays(startOfCurrentMonth, 1));
        const endOfPreviousMonth = endOfMonth(startOfPreviousMonth);

        let currentMonthRevenue = 0;
        let previousMonthRevenue = 0;
        let currentMonthOrders = 0;

        const salesByDay: { [key: string]: number } = {};
        const thirtyDaysAgo = subDays(now, 29);

        orders.forEach(order => {
            if (order.id === '_init' || !order.orderDate) return;
            const orderDate = order.orderDate.toDate();

            if (isWithinInterval(orderDate, { start: startOfCurrentMonth, end: endOfCurrentMonth })) {
                currentMonthOrders++;
                if (order.status === 'delivered') {
                    currentMonthRevenue += order.totalAmount;
                }
            } else if (isWithinInterval(orderDate, { start: startOfPreviousMonth, end: endOfPreviousMonth })) {
                if (order.status === 'delivered') {
                    previousMonthRevenue += order.totalAmount;
                }
            }
            
            if (isWithinInterval(orderDate, { start: thirtyDaysAgo, end: now }) && order.status === 'delivered') {
                 const day = format(orderDate, 'MMM d');
                 salesByDay[day] = (salesByDay[day] || 0) + order.totalAmount;
            }
        });
        
        const growth = previousMonthRevenue > 0
            ? ((currentMonthRevenue - previousMonthRevenue) / previousMonthRevenue) * 100
            : currentMonthRevenue > 0 ? 100 : 0;
            
        const chartDataPoints = Array.from({ length: 30 }, (_, i) => {
            const date = subDays(now, i);
            const day = format(date, 'MMM d');
            return {
                date: day,
                sales: salesByDay[day] || 0,
            };
        }).reverse();

        return {
            totalRevenue: currentMonthRevenue,
            revenueGrowth: growth,
            totalOrders: currentMonthOrders,
            chartData: chartDataPoints,
        };

    }, [orders]);
    
    const totalReviews = reviews ? reviews.filter(r => r.id !== '_init').length : 0;
    
    const averageRating = React.useMemo(() => {
        if (!reviews || totalReviews === 0) return 0;
        return reviews.filter(r => r.id !== '_init').reduce((sum, review) => sum + review.rating, 0) / totalReviews;
    }, [reviews, totalReviews]);

    const ratingDistribution = React.useMemo(() => {
        if (!reviews || totalReviews === 0) {
            return { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
        }
        const counts = reviews.filter(r => r.id !== '_init').reduce((acc, review) => {
            const rating = Math.round(review.rating);
            if (rating >= 1 && rating <= 5) {
                acc[rating] = (acc[rating] || 0) + 1;
            }
            return acc;
        }, {} as Record<number, number>);

        return {
            5: ((counts[5] || 0) / totalReviews) * 100,
            4: ((counts[4] || 0) / totalReviews) * 100,
            3: ((counts[3] || 0) / totalReviews) * 100,
            2: ((counts[2] || 0) / totalReviews) * 100,
            1: ((counts[1] || 0) / totalReviews) * 100,
        };
    }, [reviews, totalReviews]);

    const { activeOrders, pastOrders } = React.useMemo(() => {
        const active = ['pending', 'preparing', 'ready', 'out_for_delivery'];
        return {
            activeOrders: orders?.filter(o => o.id !== '_init' && active.includes(o.status)) || [],
            pastOrders: orders?.filter(o => o.id !== '_init' && !active.includes(o.status)) || [],
        };
    }, [orders]);


    useEffect(() => {
        if (!isUserLoading && isVendorLoading === false && (!user || !vendor)) {
            router.push('/vendor/login');
        }
    }, [isUserLoading, isVendorLoading, user, vendor, router]);
    
    if (isUserLoading || isVendorLoading || !user || !vendor) {
        return <LoadingSpinner />;
    }
    
    const filteredMenuItems = menuItems?.filter(i => i.id !== '_init') || [];

    const handleStatusChange = (orderId: string, status: Order['status']) => {
        if (!user || !firestore) return;
        const orderRef = doc(firestore, 'vendors', user.uid, 'food_orders', orderId);
        setDocumentNonBlocking(orderRef, { status }, { merge: true });
        toast({
            title: "Order Status Updated",
            description: `Order #${orderId.substring(0,6)} is now ${status}.`,
        });
    };

  return (
    <Dialog open={isAddMenuOpen} onOpenChange={setIsAddMenuOpen}>
        <div className="relative flex h-auto min-h-screen w-full flex-col bg-background-dark font-display overflow-x-hidden text-white">
        <header className="sticky top-0 z-40 flex items-center bg-background-dark/95 backdrop-blur-md p-4 pb-2 justify-between border-b border-white/5">
            <Button variant="ghost" size="icon" className="text-white shrink-0">
            <Menu className="text-3xl" />
            </Button>
            <div className="flex flex-col items-center flex-1">
            <h2 className="text-white text-lg font-bold leading-tight tracking-tight">{vendor?.name}</h2>
                {vendor.isOpen ? (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-[#0bda0b] uppercase tracking-wider">
                        <span className="block w-1.5 h-1.5 rounded-full bg-[#0bda0b] animate-pulse"></span>
                        Open for Orders
                    </span>
                ) : (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-red-500 uppercase tracking-wider">
                        <span className="block w-1.5 h-1.5 rounded-full bg-red-500"></span>
                        Closed
                    </span>
                )}
            </div>
            <div className="flex size-12 items-center justify-end">
                <Link href="/vendor/profile">
                    <div className="relative cursor-pointer">
                        <Avatar className="w-10 h-10 border-2 border-primary">
                            <AvatarImage src={user.photoURL || ''} />
                            <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
                        </Avatar>
                        {activeOrders.length > 0 && 
                            <div className="absolute -top-1 -right-1 w-4 h-4 bg-primary rounded-full flex items-center justify-center text-[10px] font-bold text-white border border-background-dark">
                                {activeOrders.length}
                            </div>
                        }
                    </div>
                </Link>
            </div>
        </header>
        
        <Tabs defaultValue="analytics" className="w-full">
            <TabsList className="grid w-full grid-cols-4 sticky top-[73px] z-30 bg-background-dark rounded-none border-b border-white/5 h-auto p-0">
            <TabsTrigger value="analytics" className="flex-col h-auto py-3 gap-1 rounded-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none text-white/40">
                <BarChart />
                <span className="text-xs font-bold uppercase tracking-wider">Analytics</span>
            </TabsTrigger>
            <TabsTrigger value="orders" className="flex-col h-auto py-3 gap-1 rounded-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none text-white/40">
                <Receipt />
                <span className="text-xs font-bold uppercase tracking-wider">Orders</span>
            </TabsTrigger>
            <TabsTrigger value="menu" className="flex-col h-auto py-3 gap-1 rounded-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none text-white/40">
                <Utensils />
                <span className="text-xs font-bold uppercase tracking-wider">Menu</span>
            </TabsTrigger>
            <TabsTrigger value="reviews" className="flex-col h-auto py-3 gap-1 rounded-none data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none text-white/40">
                <Star />
                <span className="text-xs font-bold uppercase tracking-wider">Reviews</span>
            </TabsTrigger>
            </TabsList>

            <main className="flex-1 flex flex-col gap-6 p-4 pb-24">
            <TabsContent value="analytics">
                <section>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-white tracking-light text-xl font-bold leading-tight">This Month's Overview</h2>
                    <Button asChild variant="link" className="text-xs font-bold uppercase tracking-wider text-primary hover:text-white transition-colors">
                        <Link href="/vendor/reports/orders">View Reports</Link>
                    </Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Card className="col-span-2 p-5 bg-gradient-to-br from-surface-highlight to-surface-dark border border-white/5 relative overflow-hidden group">
                        <DollarSign className="absolute right-0 top-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-6xl text-primary"/>
                        <p className="text-[#cb9090] text-sm font-medium uppercase tracking-wider">Total Revenue</p>
                        <div className="flex items-end gap-3">
                            <p className="text-white tracking-tight text-3xl font-bold">₣{totalRevenue.toLocaleString()}</p>
                            <div className={cn("flex items-center text-sm font-bold bg-opacity-10 px-2 py-0.5 rounded mb-1", revenueGrowth >= 0 ? "text-green-400 bg-green-400" : "text-red-400 bg-red-400")}>
                                <TrendingUp className="text-sm mr-0.5"/> {revenueGrowth.toFixed(1)}%
                            </div>
                        </div>
                    </Card>
                    <Card className="p-4 bg-surface-dark border border-white/5">
                        <p className="text-[#cb9090] text-xs font-medium uppercase tracking-wider">Total Orders</p>
                        <p className="text-white tracking-tight text-2xl font-bold">{totalOrders}</p>
                        <p className="text-white/50 text-xs">{activeOrders.length} active</p>
                    </Card>
                    <Card className="p-4 bg-surface-dark border border-white/5">
                        <p className="text-[#cb9090] text-xs font-medium uppercase tracking-wider">Avg Rating</p>
                        <div className="flex items-center gap-1">
                        <p className="text-white tracking-tight text-2xl font-bold">{averageRating.toFixed(1)}</p>
                        <Star className="text-yellow-500 text-sm fill-current" />
                        </div>
                        <p className="text-white/50 text-xs">From {totalReviews} reviews</p>
                    </Card>
                </div>
                </section>
                <section className="mt-6">
                     <Card className="col-span-1 lg:col-span-4 bg-surface-dark border border-white/5">
                        <CardHeader>
                            <CardTitle className="text-white">Sales Overview (Last 30 Days)</CardTitle>
                        </CardHeader>
                        <CardContent className="pl-2 h-[250px]">
                            <ChartContainer config={chartConfig} className="w-full h-full">
                                <AreaChart accessibilityLayer data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                    <XAxis dataKey="date" tick={{ fill: 'rgba(255,255,255,0.6)' }} tickLine={{ stroke: 'rgba(255,255,255,0.2)' }} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                                    <ChartTooltip cursor={{fill: 'rgba(255,255,255,0.1)'}} content={<ChartTooltipContent indicator="dot" />} />
                                    <defs>
                                        <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="var(--color-sales)" stopOpacity={0.8}/>
                                            <stop offset="95%" stopColor="var(--color-sales)" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <Area type="monotone" dataKey="sales" stroke="var(--color-sales)" fillOpacity={1} fill="url(#colorSales)" />
                                </AreaChart>
                            </ChartContainer>
                        </CardContent>
                    </Card>
                </section>
            </TabsContent>
            
            <TabsContent value="orders" className="space-y-6">
                <section>
                    <h2 className="text-white tracking-light text-xl font-bold leading-tight mb-3">Active Orders ({activeOrders.length})</h2>
                    {areOrdersLoading ? <p>Loading orders...</p> : activeOrders.length > 0 ? (
                        <div className="flex flex-col gap-3">
                            {activeOrders.map(order => (
                                <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-8 bg-surface-dark rounded-xl border border-dashed border-white/10">
                            <p className="text-muted-foreground">No active orders right now.</p>
                        </div>
                    )}
                </section>

                 <section>
                    <h2 className="text-white tracking-light text-xl font-bold leading-tight mb-3">Order History</h2>
                    {areOrdersLoading ? <p>Loading history...</p> : pastOrders.length > 0 ? (
                        <div className="flex flex-col gap-3">
                             {pastOrders.map(order => (
                                <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} />
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-8 bg-surface-dark rounded-xl border border-dashed border-white/10">
                            <p className="text-muted-foreground">No past orders yet.</p>
                        </div>
                    )}
                </section>
            </TabsContent>

            <TabsContent value="menu">
                <section>
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-white tracking-light text-xl font-bold leading-tight">Manage Menu</h2>
                        <DialogTrigger asChild>
                            <Button variant="default" size="sm" className="flex items-center gap-1 text-xs">
                                <Plus className="h-4 w-4" /> Add New Item
                            </Button>
                        </DialogTrigger>
                    </div>

                    {areMenuItemsLoading ? (
                        <div className="text-center py-8"><LoadingSpinner /></div>
                    ) : filteredMenuItems.length > 0 ? (
                        <div className="space-y-3">
                            {filteredMenuItems.map(item => (
                                <div key={item.id} className="bg-surface-dark rounded-xl p-3 border border-white/5 flex gap-3 items-center group relative overflow-hidden">
                                    <div className="w-20 h-20 shrink-0 rounded-lg overflow-hidden relative">
                                        {item.imageUrl ? 
                                            <Image alt={item.name} src={item.imageUrl} fill className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                                            : <div className="w-full h-full bg-surface-highlight flex items-center justify-center"><Utensils className="text-white/20"/></div>
                                        }
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-start mb-1">
                                            <h4 className="text-white font-bold text-base truncate pr-2">{item.name}</h4>
                                            <p className="text-primary font-bold text-sm">₣{item.price ? item.price.toFixed(2) : '0.00'}</p>
                                        </div>
                                        <p className="text-white/40 text-xs line-clamp-1 mb-2 font-body">{item.description}</p>
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <span className={cn("w-2 h-2 rounded-full", item.inStock ? "bg-green-500" : "bg-yellow-500")}></span>
                                                <span className={cn("text-[10px] font-medium uppercase tracking-wider", item.inStock ? "text-white/60" : "text-yellow-500")}>
                                                    {item.inStock ? 'In Stock' : 'Low Stock'}
                                                </span>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button size="icon" variant="ghost" className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white transition-colors">
                                                    <EyeOff className="h-4 w-4" />
                                                </Button>
                                                <Button size="icon" variant="ghost" className="w-8 h-8 rounded-full bg-white/5 hover:bg-primary hover:text-white flex items-center justify-center text-primary transition-colors">
                                                    <Edit className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                         <div className="text-center py-16 bg-surface-dark rounded-xl border border-dashed border-white/10">
                            <Utensils className="mx-auto text-4xl text-white/10 mb-2"/>
                            <p className="text-muted-foreground font-semibold">No menu items yet.</p>
                            <p className="text-sm text-muted-foreground/60 mt-1">Click 'Add New Item' to get started.</p>
                        </div>
                    )}
                </section>
            </TabsContent>
            
            <TabsContent value="reviews">
                {areReviewsLoading ? (
                    <div className="text-center py-8"><LoadingSpinner /></div>
                ) : (
                    <>
                        <section>
                            <div className="bg-surface-dark rounded-xl p-5 border border-white/5 shadow-lg shadow-black/10">
                            {totalReviews > 0 ? (
                                    <div className="flex items-start justify-between">
                                        <div className="flex flex-col">
                                            <h3 className="text-white text-lg font-bold mb-1">Overall Rating</h3>
                                            <div className="flex items-end gap-2">
                                                <span className="text-5xl font-bold text-white tracking-tighter">{averageRating.toFixed(1)}</span>
                                                <div className="flex flex-col mb-1.5">
                                                    <div className="flex text-yellow-500 text-lg mb-0.5">
                                                        {Array.from({ length: 5 }).map((_, i) => (
                                                            <Star key={i} className={cn("fill-current", i < Math.round(averageRating) ? "text-yellow-500" : "text-white/20")} />
                                                        ))}
                                                    </div>
                                                    <span className="text-white/40 text-xs font-medium">{totalReviews} Review{totalReviews !== 1 && 's'}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex-1 max-w-[160px] flex flex-col gap-1.5 pt-1">
                                            <RatingBar rating={5} percentage={ratingDistribution[5]} />
                                            <RatingBar rating={4} percentage={ratingDistribution[4]} />
                                            <RatingBar rating={3} percentage={ratingDistribution[3]} />
                                            <RatingBar rating={2} percentage={ratingDistribution[2]} />
                                            <RatingBar rating={1} percentage={ratingDistribution[1]} />
                                        </div>
                                    </div>
                            ) : (
                                    <div className="text-center py-4">
                                        <p className="text-white/60 font-medium">No reviews have been made yet.</p>
                                    </div>
                            )}
                            </div>
                        </section>
                        
                        {totalReviews > 0 && (
                            <section className="mt-6">
                                {reviews.filter(r => r.id !== '_init').map(review => (
                                    <Card key={review.id} className="bg-surface-dark p-5 border border-white/5 mb-4">
                                        <div className="flex items-start justify-between mb-3">
                                            <div className="flex items-center gap-3">
                                                <Avatar className="w-10 h-10 border border-white/10">
                                                    <AvatarImage src={review.userAvatar} />
                                                    <AvatarFallback>{(review.userName?.charAt(0) ?? "U").toUpperCase()}</AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <h4 className="text-white font-bold text-sm">{review.userName || 'Anonymous'}</h4>
                                                    <span className="text-[10px] text-white/40">Verified Order • {review.createdAt?.toDate().toLocaleDateString()}</span>
                                                </div>
                                            </div>
                                            <div className="bg-surface-highlight px-2 py-1 rounded-md border border-white/5 flex text-yellow-500 text-xs">
                                                {Array.from({length: 5}).map((_, i) => <Star key={i} className={i < review.rating ? 'fill-current' : 'text-white/20'} />)}
                                            </div>
                                        </div>
                                        <p className="text-white/90 text-sm leading-relaxed mb-4">{review.comment}</p>
                                    </Card>
                                ))}
                            </section>
                        )}
                    </>
                )}
            </TabsContent>
            </main>
        </Tabs>

        <DialogContent className="bg-surface-highlight border-white/10 text-white">
            <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                     <span className="bg-primary/20 p-1 rounded text-primary"><Plus/></span>
                    Add New Menu Item
                </DialogTitle>
            </DialogHeader>
             <AddMenuItemForm onFormSubmit={() => setIsAddMenuOpen(false)} />
        </DialogContent>
        </div>
    </Dialog>
  );
}
