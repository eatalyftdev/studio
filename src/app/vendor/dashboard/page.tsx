
'use client';

import React from 'react';
import {
  BarChart,
  Receipt,
  Utensils,
  Star,
  Users,
  TrendingUp,
  CheckCircle,
  Plus,
  Menu,
  Bell,
  Edit,
  Reply,
  AlertCircle,
  MoreVertical,
  Flag,
  ChevronDown,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, collectionGroup, limit } from 'firebase/firestore';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import LoadingSpinner from '@/components/loading-spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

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
};

const mockMenu = [
    { id: 'item-3a', name: 'Margherita Pizza', category: 'Main Course', price: 18.00, inStock: true, imageUrl: "https://images.unsplash.com/photo-1598023696416-0193a0bcd302?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwyfHxtYXJnaGVyaXRhJTIwcGl6emF8ZW58MHx8fHwxNzY1MzQyODcwfDA&ixlib=rb-4.1.0&q=80&w=1080" },
    { id: 'item-1b', name: 'BBQ Ribs', category: 'Main Course', price: 24.00, inStock: false, imageUrl: "https://images.unsplash.com/photo-1544025162-d76694265947?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwxfHxiYnElMjByaWJzfGVufDB8fHx8MTc2NjM5NDg1N3ww&ixlib=rb-4.1.0&q=80&w=1080" },
    { id: 'item-1c', name: 'Gelato', category: 'Dessert', price: 8.00, inStock: true, imageUrl: "https://images.unsplash.com/photo-1570197788417-0e82375c934d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwzfHx2YW5pbGxhJTIwaWNlJTIwY3JlYW18ZW58MHx8fHwxNzY2Mzk0ODg2fDA&ixlib=rb-4.1.0&q=80&w=1080" }
];

const mockReviews = [
  {
    id: 1,
    name: 'Emily R.',
    avatarUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAXpKVcZ15ut7B8vw3nVyQSws4co-jZct_Qe-se8Z1ycn8sxveCTXDgqF-8htb7JkhlOu1zsGdZO2VhflU8yBEBgWDWf7ZMtYaWGPrQ0yBBlTewa-pFR8YDH2l4hDtaT6JHM0hKL-9NvL8Dv7qq9Pn5SZo8LX9cmQSfk2LsVgc0Lp_ok2Z2HiF5SmfpOX7A2v-qI9JMqiVFvYBC-6ZHYM_Vx19i8urMyrn-r6w8VxTtIU_V1nguR-2HtJXR6DrcIsRUeS3WEAD8ZA',
    date: '2h ago',
    rating: 5,
    comment:
      'Absolutely obsessed with the Tiramisu! The delivery was faster than expected and the packaging kept everything perfect. Will definitely be a regular. 🍝🍷',
    replied: false,
  },
  {
    id: 2,
    name: 'John D.',
    avatarUrl: '', // Will use fallback
    date: '1d ago',
    rating: 4,
    comment:
      "The Margherita Pizza was good, but slightly cold when it arrived. The crust was perfect though! Maybe consider insulated bags for longer trips?",
    replied: true,
    replyText:
      "Hi John, thank you for the feedback! We apologize for the temperature issue. We're upgrading our delivery bags this week to ensure piping hot pizza every time. Hope you try us again!",
  },
  {
    id: 3,
    name: 'Marcus K.',
    avatarUrl: '',
    date: '2d ago',
    rating: 2,
    comment:
      'Portion size was very small for the price. I ordered the "Large" pasta but it looked like an appetizer. Disappointed given the hype.',
    replied: false,
    needsReply: true,
  },
   {
    id: 4,
    name: 'Sarah L.',
    avatarUrl: '',
    date: '3d ago',
    rating: 5,
    comment: 'Best risotto in town!',
    replied: false,
    tags: ['Risotto ai Funghi'],
  },
];


const RatingBar = ({ rating, percentage }: { rating: number, percentage: number}) => (
  <div className="flex items-center gap-2 text-xs text-white/60">
    <span className="w-2 font-bold">{rating}</span>
    <Progress value={percentage} className="h-1.5 flex-1 bg-white/10" indicatorClassName="bg-primary" />
  </div>
);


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
    const [activeTab, setActiveTab] = React.useState('Analytics');

    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        // Correctly query the subcollection
        return query(collection(firestore, 'vendors', user.uid, 'food_orders'));
    }, [user, firestore]);
    
    const reviewQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        // Correctly query the subcollection
        return query(collection(firestore, 'vendors', user.uid, 'reviews'), limit(1));
    }, [user, firestore]);

    const { data: vendor, isLoading: isVendorLoading } = useDoc<Vendor>(vendorRef);
    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewQuery);
    
    const isLoading = isUserLoading || isVendorLoading || areOrdersLoading || areReviewsLoading;
    
    if (isLoading) {
        return <div className="flex items-center justify-center min-h-screen">Loading dashboard...</div>;
    }

    if (!user) {
        router.replace('/vendor/login');
        return <LoadingSpinner />;
    }
    
    if (!vendor && !isVendorLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen p-4 text-center">
                <AlertCircle className="w-12 h-12 text-destructive mb-4" />
                <h1 className="text-2xl font-bold">Vendor Profile Not Found</h1>
                <p className="text-muted-foreground mt-2">We couldn't find a vendor profile associated with your account. Please contact support.</p>
                <Button onClick={() => router.push('/contact')} className="mt-6">Contact Support</Button>
            </div>
        )
    }

    const filteredOrders = orders?.filter(o => o.id !== '_init') || [];
    const filteredReviews = reviews?.filter(r => r.id !== '_init') || [];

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
                {filteredOrders.length > 0 && 
                    <div className="absolute -top-1 -right-1 w-4 h-4 bg-primary rounded-full flex items-center justify-center text-[10px] font-bold text-white border border-background-dark">
                        {filteredOrders.length}
                    </div>
                }
            </div>
        </div>
      </header>
      
      <Tabs defaultValue="Analytics" onValueChange={setActiveTab}>
        <TabsList asChild>
            <div className="sticky top-[73px] z-30 bg-background-dark border-b border-[#683131]">
                <div className="flex overflow-x-auto scrollbar-hide px-2">
                    {tabs.map(tab => (
                        <TabsTrigger key={tab.label} value={tab.label} asChild>
                             <div className={`flex min-w-[100px] flex-col items-center justify-center border-b-[3px] pb-3 pt-4 px-2 hover:text-white transition-colors cursor-pointer ${activeTab === tab.label ? 'border-b-primary text-white' : 'border-b-transparent text-[#cb9090]'}`}>
                                <tab.icon className="text-[20px] mb-1"/>
                                <p className="text-xs font-bold uppercase tracking-wider">{tab.label}</p>
                            </div>
                        </TabsTrigger>
                    ))}
                </div>
            </div>
        </TabsList>
      
        <main className="flex-1 flex flex-col gap-6 p-4 pb-24">
            <TabsContent value="Analytics">
                <section>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-white tracking-light text-xl font-bold leading-tight">Overview Today</h2>
                    <Button variant="link" className="text-xs font-bold uppercase tracking-wider text-primary hover:text-white transition-colors" disabled>View Report</Button>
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
                        <p className="text-white tracking-tight text-2xl font-bold">{filteredOrders.length}</p>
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
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-white tracking-light text-xl font-bold leading-tight">Live Orders</h2>
                    </div>
                    {filteredOrders.length > 0 ? (
                        <div className="flex flex-col gap-3">
                            {filteredOrders.map(order => (
                                <Card key={order.id} className="bg-surface-dark p-4 border border-white/5">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className="font-bold text-white">Order #{order.id.substring(0, 6)}</p>
                                            <p className="text-xs text-white/60">{Array.isArray(order.items) ? order.items.map(i => i.name).join(', ') : 'No items listed'}</p>
                                        </div>
                                        <span className="text-sm font-bold text-primary">₣{typeof order.totalAmount === 'number' ? order.totalAmount.toFixed(2) : '0.00'}</span>
                                    </div>
                                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/10">
                                        <div className="flex items-center gap-2">
                                            <Users className="text-white/60 text-sm"/>
                                            <span className="text-xs text-white/80">{order.customerName || 'Customer'}</span>
                                        </div>
                                        <Button size="sm" variant="secondary" className="text-xs">View Details</Button>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-8 bg-surface-dark rounded-xl border border-dashed border-white/10">
                            <p className="text-muted-foreground">No active orders right now.</p>
                        </div>
                    )}
                </section>

                <section>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-white tracking-light text-xl font-bold leading-tight">Top Menu Items</h2>
                    <Button variant="link" className="text-xs font-bold text-primary uppercase tracking-wider hover:text-white transition-colors" disabled>Manage Menu</Button>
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
                        {filteredReviews.length > 0 ? filteredReviews.map(review => (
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
                                <Button variant="link" size="sm" className="text-xs font-bold text-primary p-0" disabled>
                                    <Reply className="mr-1 h-3 w-3"/> Reply
                                </Button>
                            </div>
                        )) : <p className="text-center text-sm text-muted-foreground">No reviews yet.</p>}
                    </div>
                </section>
            </TabsContent>
            <TabsContent value="Reviews">
                 <section>
                    <div className="bg-surface-dark rounded-xl p-5 border border-white/5 shadow-lg shadow-black/10">
                    <div className="flex items-start justify-between">
                        <div className="flex flex-col">
                        <h3 className="text-white text-lg font-bold mb-1">Overall Rating</h3>
                        <div className="flex items-end gap-2">
                            <span className="text-5xl font-bold text-white tracking-tighter">4.9</span>
                            <div className="flex flex-col mb-1.5">
                            <div className="flex text-yellow-500 mb-0.5">
                                {[...Array(5)].map((_, i) => (
                                <Star key={i} className={`w-5 h-5 ${i < 4 ? 'fill-current' : ''} ${i === 4 ? 'fill-current text-yellow-500/50' : ''}`} />
                                ))}
                            </div>
                            <span className="text-white/40 text-xs font-medium">142 Reviews</span>
                            </div>
                        </div>
                        </div>
                        <div className="flex-1 max-w-[160px] flex flex-col gap-1.5 pt-1">
                            <RatingBar rating={5} percentage={85} />
                            <RatingBar rating={4} percentage={10} />
                            <RatingBar rating={3} percentage={3} />
                            <RatingBar rating={2} percentage={1} />
                            <RatingBar rating={1} percentage={1} />
                        </div>
                    </div>
                    </div>
                </section>
                <section className="sticky top-[145px] z-20 -mx-4 px-4 py-2 bg-background-dark/95 backdrop-blur-sm">
                    <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide pb-2">
                    <Button variant="outline" size="icon" className="shrink-0">
                        <SlidersHorizontal />
                    </Button>
                    <Button className="shrink-0" variant="default">All Reviews</Button>
                    <Button className="shrink-0 whitespace-nowrap" variant="secondary">Unreplied <span className="bg-red-500/20 text-primary text-xs font-bold px-1.5 py-0.5 rounded ml-1">3</span></Button>
                    <Button className="shrink-0" variant="secondary">5 Stars</Button>
                    <Button className="shrink-0" variant="secondary">Photos Only</Button>
                    </div>
                    <div className="flex items-center justify-between mt-2 px-1">
                    <p className="text-white/40 text-xs font-medium uppercase tracking-wider">
                        Sorted by: <span className="text-white">Newest First</span>
                    </p>
                    <ArrowUpDown className="text-white/40 h-4 w-4" />
                    </div>
                </section>
                 <section className="flex flex-col gap-4 mt-4">
                    {mockReviews.map((review) => (
                    <article key={review.id} className={`bg-surface-dark rounded-xl p-5 border ${review.needsReply ? 'border-red-500/20' : 'border-white/5'} relative overflow-hidden`}>
                        {review.needsReply && <div className="absolute top-0 right-0 w-16 h-16 bg-red-500/5 rounded-bl-full -mr-8 -mt-8"></div>}
                        <div className="flex items-start justify-between mb-3 relative z-10">
                            <div className="flex items-center gap-3">
                                <Avatar className="h-10 w-10">
                                    <AvatarImage src={review.avatarUrl} />
                                    <AvatarFallback>{review.name.split(' ').map(n => n[0]).join('')}</AvatarFallback>
                                </Avatar>
                                <div>
                                    <h4 className="font-bold text-sm">{review.name}</h4>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-white/40">Verified Order • {review.date}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="bg-surface-highlight px-2 py-1 rounded-md border border-white/5">
                                <div className="flex text-yellow-500">
                                    {[...Array(5)].map((_, i) => (
                                        <Star key={i} className={`w-3.5 h-3.5 ${i < review.rating ? 'fill-current' : 'text-white/20'}`} />
                                    ))}
                                </div>
                            </div>
                        </div>
                        <p className="text-white/90 text-sm leading-relaxed mb-4 relative z-10">{review.comment}</p>
                        {review.tags && (
                            <div className="flex gap-2 mb-4">
                                {review.tags.map(tag => (
                                    <span key={tag} className="text-xs px-2 py-1 rounded bg-white/5 text-white/60">{tag}</span>
                                ))}
                            </div>
                        )}
                        {review.replied ? (
                            <>
                                <div className="bg-surface-highlight/50 rounded-lg p-3 mb-4 border-l-2 border-primary">
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                                            You replied
                                        </span>
                                        <span className="text-xs text-white/30">Yesterday</span>
                                    </div>
                                    <p className="text-white/70 text-xs italic">{review.replyText}</p>
                                </div>
                                <div className="flex items-center gap-3 border-t border-white/5 pt-3">
                                    <Button variant="ghost" size="sm" className="flex items-center gap-1 text-white/50 hover:text-white">
                                        <Edit className="h-4 w-4"/> Edit Reply
                                    </Button>
                                    <div className="ml-auto flex gap-2">
                                        <Button variant="ghost" size="icon" className="text-white/40 hover:text-white">
                                            <Flag className="h-4 w-4"/>
                                        </Button>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="flex items-center gap-3 border-t border-white/5 pt-3 relative z-10">
                                <Button className="flex-1" variant={review.needsReply ? 'secondary' : 'default'} size="sm" disabled>
                                    <Reply className="mr-2 h-4 w-4"/> {review.needsReply ? 'Reply Now' : 'Reply to Feedback'}
                                </Button>
                                <Button variant="ghost" size="icon" className="text-white/40 hover:text-white">
                                    <MoreVertical className="h-4 w-4"/>
                                </Button>
                            </div>
                        )}
                    </article>
                    ))}
                </section>
                <div className="flex justify-center mt-4">
                    <Button variant="ghost" className="text-xs font-bold text-white/40 uppercase tracking-wider hover:text-white flex items-center gap-1">
                        Load More Reviews <ChevronDown className="h-4 w-4" />
                    </Button>
                </div>
            </TabsContent>
            {/* Other tab contents can be added here */}
        </main>
    </Tabs>

       <Button className="fixed bottom-6 right-6 w-14 h-14 bg-primary text-white rounded-full shadow-[0_4px_20px_rgba(242,13,13,0.4)] flex items-center justify-center hover:scale-105 transition-transform z-50">
            <Plus className="text-2xl" />
        </Button>
    </div>
  );
}
