'use client';

import {
  BarChart,
  Receipt,
  Utensils,
  Star,
  Users,
  TrendingUp,
  CheckCircle,
  Printer,
  Plus,
  Menu,
  Bell,
  Edit,
  Reply,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';

type Vendor = {
  id: string;
  name: string;
  isOpen: boolean;
};

type Order = {
  id: string;
  userId: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out for delivery' | 'delivered';
  items: { name: string; quantity: number }[];
  customerName?: string; // Assume we'll fetch this
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
}

const mockMenu = [
    { id: 'item-3a', name: 'Margherita Pizza', category: 'Main Course', price: 18.00, inStock: true, imageUrl: "https://images.unsplash.com/photo-1598023696416-0193a0bcd302?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwyfHxtYXJnaGVyaXRhJTIwcGl6emF8ZW58MHx8fHwxNzY1MzQyODcwfDA&ixlib=rb-4.1.0&q=80&w=1080" },
    { id: 'item-1b', name: 'BBQ Ribs', category: 'Main Course', price: 24.00, inStock: false, imageUrl: "https://images.unsplash.com/photo-1544025162-d76694265947?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwxfHxiYnElMjByaWJzfGVufDB8fHx8MTc2NjM5NDg1N3ww&ixlib=rb-4.1.0&q=80&w=1080" },
    { id: 'item-1c', name: 'Gelato', category: 'Dessert', price: 8.00, inStock: true, imageUrl: "https://images.unsplash.com/photo-1570197788417-0e82375c934d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwzfHx2YW5pbGxhJTIwaWNlJTIwY3JlYW18ZW58MHx8fHwxNzY2Mzk0ODg2fDA&ixlib=rb-4.1.0&q=80&w=1080" }
]

const tabs = [
    { label: 'Analytics', icon: BarChart, href: '#' },
    { label: 'Orders', icon: Receipt, href: '#' },
    { label: 'Menu', icon: Utensils, href: '#' },
    { label: 'Reviews', icon: Star, href: '#' },
    { label: 'Customers', icon: Users, href: '#' },
];


export default function VendorDashboardPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const activeTab = 'Analytics';

    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'food_orders'), 
            where('vendorId', '==', user.uid),
            where('status', 'in', ['pending', 'preparing', 'ready'])
        );
    }, [user, firestore]);

     const reviewQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'reviews'), where('vendorId', '==', user.uid), limit(1));
    }, [user, firestore]);

    const { data: vendor, isLoading: isVendorLoading } = useDoc<Vendor>(vendorRef);
    const { data: orders, isLoading: areOrdersLoading, error: ordersError } = useCollection<Order>(ordersQuery);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewQuery);
    
    if (isUserLoading || isVendorLoading) {
        return null;
    }

    if (!user) {
        return null;
    }
    
    if (!vendor && !isVendorLoading) {
        return <div className="text-center p-8">Vendor profile not found. Contact support.</div>
    }

  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col bg-background-dark font-display overflow-x-hidden text-white">
      <header className="sticky top-0 z-40 flex items-center bg-background-dark/95 backdrop-blur-md p-4 pb-2 justify-between border-b border-white/5">
        <Button variant="ghost" size="icon" className="text-white shrink-0">
          <Menu className="text-3xl" />
        </Button>
        <div className="flex flex-col items-center flex-1">
          <h2 className="text-white text-lg font-bold leading-tight tracking-tight">{vendor?.name}</h2>
          <span className="flex items-center gap-1 text-[10px] font-bold text-[#0bda0b] uppercase tracking-wider">
            <span className="block w-1.5 h-1.5 rounded-full bg-[#0bda0b] animate-pulse"></span>
            Open for Orders
          </span>
        </div>
        <div className="flex size-12 items-center justify-end">
            <div className="relative cursor-pointer">
                <Avatar className="w-10 h-10 border-2 border-primary">
                    <AvatarImage src={user.photoURL || ''} />
                    <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
                </Avatar>
                {orders && orders.length > 0 && 
                    <div className="absolute -top-1 -right-1 w-4 h-4 bg-primary rounded-full flex items-center justify-center text-[10px] font-bold text-white border border-background-dark">
                        {orders.length}
                    </div>
                }
            </div>
        </div>
      </header>
      
      <nav className="sticky top-[73px] z-30 bg-background-dark border-b border-[#683131]">
        <div className="flex overflow-x-auto scrollbar-hide px-2">
            {tabs.map(tab => (
                <Link key={tab.label} href={tab.href} className={`flex min-w-[100px] flex-col items-center justify-center border-b-[3px] pb-3 pt-4 px-2 hover:text-white transition-colors ${activeTab === tab.label ? 'border-b-primary text-white' : 'border-b-transparent text-[#cb9090]'}`}>
                    <tab.icon className="text-[20px] mb-1"/>
                    <p className="text-xs font-bold uppercase tracking-wider">{tab.label}</p>
                </Link>
            ))}
        </div>
      </nav>

      <main className="flex-1 flex flex-col gap-6 p-4 pb-24">
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-white tracking-light text-xl font-bold leading-tight">Overview Today</h2>
            <Button variant="link" className="text-xs font-bold uppercase tracking-wider text-primary hover:text-white transition-colors">View Report</Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Card className="col-span-2 p-5 bg-gradient-to-br from-surface-highlight to-surface-dark border border-white/5 relative overflow-hidden group">
                <Receipt className="absolute right-0 top-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-6xl text-primary"/>
                <p className="text-[#cb9090] text-sm font-medium uppercase tracking-wider">Total Revenue</p>
                <div className="flex items-end gap-3">
                    <p className="text-white tracking-tight text-3xl font-bold">₣1,250.00</p>
                    <div className="flex items-center text-[#0bda0b] text-sm font-bold bg-[#0bda0b]/10 px-2 py-0.5 rounded mb-1">
                        <TrendingUp className="text-sm mr-0.5"/> 12%
                    </div>
                </div>
            </Card>
            <Card className="p-4 bg-surface-dark border border-white/5">
                <p className="text-[#cb9090] text-xs font-medium uppercase tracking-wider">Active Orders</p>
                <p className="text-white tracking-tight text-2xl font-bold">{orders?.length || 0}</p>
                <p className="text-[#0bda0b] text-xs font-bold">+2 vs last hr</p>
            </Card>
             <Card className="p-4 bg-surface-dark border border-white/5">
                <p className="text-[#cb9090] text-xs font-medium uppercase tracking-wider">Avg Rating</p>
                 <div className="flex items-center gap-1">
                    <p className="text-white tracking-tight text-2xl font-bold">4.9</p>
                    <Star className="text-yellow-500 text-sm fill-current" />
                </div>
                <p className="text-white/50 text-xs">Based on 142 reviews</p>
            </Card>
          </div>
        </section>

        <section>
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-white tracking-light text-xl font-bold leading-tight">Live Orders <span className="bg-primary text-white text-xs px-2 py-0.5 rounded-full ml-2 align-middle">{orders?.length || 0}</span></h2>
                <Button variant="link" className="text-xs font-bold text-primary uppercase tracking-wider hover:text-white transition-colors">See All</Button>
            </div>
            <div className="flex flex-col gap-3">
                {areOrdersLoading && <div className="text-center p-8">Loading activities...</div>}
                {ordersError && <div className="text-center p-8 text-destructive flex items-center justify-center gap-2"><AlertCircle /> Could not load activities.</div>}
                {orders && orders.length > 0 ? (
                    orders.map(order => (
                         <div key={order.id} className={`bg-surface-dark rounded-xl p-4 border-l-4 ${order.status === 'ready' ? 'border-primary' : 'border-yellow-500'} shadow-lg shadow-black/20`}>
                            <div className="flex justify-between items-start mb-3">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase tracking-wider ${order.status === 'ready' ? 'bg-primary/20 text-primary' : 'bg-yellow-500/20 text-yellow-500'}`}>{order.status}</span>
                                        <span className="text-white/40 text-xs font-mono">#{order.id.substring(0, 8).toUpperCase()}</span>
                                    </div>
                                    <h3 className="text-white font-bold text-lg">{order.customerName || 'Customer'}</h3>
                                </div>
                                <div className="text-right">
                                    <p className="text-white font-bold text-lg">₣{order.totalAmount.toFixed(2)}</p>
                                    <p className="text-white/40 text-xs">Paid</p>
                                </div>
                            </div>
                            <div className="border-t border-white/5 py-3 mb-2">
                                {order.items.map(item => (
                                     <p key={item.name} className="text-sm text-gray-300"><span className="text-primary font-bold">{item.quantity}x</span> {item.name}</p>
                                ))}
                            </div>
                            <div className="flex gap-2">
                                {order.status === 'preparing' ? (
                                    <button className="flex-1 bg-white/10 hover:bg-white/20 text-white py-2.5 rounded-lg font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 transition-colors">
                                        <CheckCircle className="text-lg"/> Mark Ready
                                    </button>
                                ) : (
                                     <button className="flex-1 bg-primary hover:bg-red-600 text-white py-2.5 rounded-lg font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 transition-colors">
                                        <CheckCircle className="text-lg"/> Pickup
                                    </button>
                                )}
                                <button className="px-3 bg-white/5 hover:bg-white/10 text-white rounded-lg flex items-center justify-center transition-colors">
                                    <Printer/>
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    !areOrdersLoading && <div className="text-center text-muted-foreground p-8">No active orders right now.</div>
                )}
            </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-white tracking-light text-xl font-bold leading-tight">Top Menu Items</h2>
            <Button variant="link" className="text-xs font-bold text-primary uppercase tracking-wider hover:text-white transition-colors">Manage Menu</Button>
          </div>
          <div className="flex overflow-x-auto gap-4 pb-4 -mx-4 px-4 scrollbar-hide">
            {mockMenu.map(item => (
                <div key={item.id} className="min-w-[160px] bg-surface-dark rounded-xl overflow-hidden border border-white/5">
                    <div className="relative h-32 w-full">
                        <Image alt={item.name} src={item.imageUrl} fill className="w-full h-full object-cover" />
                        <div className={`absolute top-2 right-2 backdrop-blur-sm rounded-full px-2 py-0.5 ${item.inStock ? 'bg-black/60' : 'bg-primary'}`}>
                            <p className="text-[10px] text-white font-bold">{item.inStock ? 'In Stock' : 'Low Stock'}</p>
                        </div>
                    </div>
                     <div className="p-3">
                        <h4 className="text-white font-bold text-sm truncate">{item.name}</h4>
                        <p className="text-white/60 text-xs mb-2">{item.category}</p>
                        <div className="flex items-center justify-between">
                            <p className="text-primary font-bold">₣{item.price.toFixed(2)}</p>
                            <Edit className="text-white/40 text-sm cursor-pointer hover:text-white"/>
                        </div>
                    </div>
                </div>
            ))}
          </div>
        </section>

         <section className="grid grid-cols-1 gap-4">
            <div>
                 <div className="flex items-center justify-between mb-3">
                    <h2 className="text-white tracking-light text-xl font-bold leading-tight">Latest Review</h2>
                </div>
                {areReviewsLoading && <p>Loading review...</p>}
                {reviews && reviews.length > 0 ? reviews.map(review => (
                     <div key={review.id} className="bg-surface-dark p-4 rounded-xl border border-white/5">
                        <div className="flex items-center justify-between mb-2">
                             <div className="flex items-center gap-2">
                                <Avatar className="w-8 h-8">
                                    <AvatarFallback>{review.userName[0]}</AvatarFallback>
                                </Avatar>
                                <p className="text-sm font-bold text-white">{review.userName}</p>
                            </div>
                            <div className="flex text-yellow-500 text-[10px]">
                                {Array.from({length: 5}).map((_, i) => <Star key={i} className={`h-4 w-4 ${i < review.rating ? 'fill-current' : ''}`}/>)}
                            </div>
                        </div>
                         <p className="text-white/80 text-sm italic mb-3">"{review.comment}"</p>
                        <Button variant="link" size="sm" className="text-xs font-bold text-primary p-0">
                            <Reply className="mr-1 h-3 w-3"/> Reply
                        </Button>
                    </div>
                )) : <p className="text-center text-sm text-muted-foreground">No reviews yet.</p>}
            </div>
         </section>
      </main>

       <Button className="fixed bottom-6 right-6 w-14 h-14 bg-primary text-white rounded-full shadow-[0_4px_20px_rgba(242,13,13,0.4)] flex items-center justify-center hover:scale-105 transition-transform z-50">
            <Plus className="text-2xl" />
        </Button>
    </div>
  );
}
