
'use client';

import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Receipt,
  Utensils,
  Star,
  Users,
  TrendingUp,
  Plus,
  Menu,
  Reply,
  MoreVertical,
  Flag,
  Edit,
  ThumbsUp,
  X,
  Settings2,
  Expand,
  SortAsc,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, collectionGroup, orderBy } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import LoadingSpinner from '@/components/loading-spinner';
import { Progress } from '@/components/ui/progress';
import Link from 'next/link';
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
  items?: { name: string; quantity: number }[];
  customerName?: string; // Assume we'll fetch this
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    createdAt?: any;
    userAvatar?: string;
    item?: string;
    isReply?: boolean;
    replyContent?: string;
};

const mockMenu = [
    { id: 'item-3a', name: 'Margherita Pizza', category: 'Main Course', price: 18.00, inStock: true, imageUrl: "https://images.unsplash.com/photo-1598023696416-0193a0bcd302?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwyfHxtYXJnaGVyaXRhJTIwcGl6emF8ZW58MHx8fHwxNzY1MzQyODcwfDA&ixlib=rb-4.1.0&q=80&w=1080" },
    { id: 'item-1b', name: 'BBQ Ribs', category: 'Main Course', price: 24.00, inStock: false, imageUrl: "https://images.unsplash.com/photo-1544025162-d76694265947?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwxfHxiYnElMjByaWJzfGVufDB8fHx8MTc2NjM5NDg1N3ww&ixlib=rb-4.1.0&q=80&w=1080" },
    { id: 'item-1c', name: 'Gelato', category: 'Dessert', price: 8.00, inStock: true, imageUrl: "https://images.unsplash.com/photo-1570197788417-0e82375c934d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwzfHx2YW5pbGxhJTIwaWNlJTIwY3JlYW18ZW58MHx8fHwxNzY2Mzk0ODg2fDA&ixlib=rb-4.1.0&q=80&w=1080" }
];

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

export default function VendorDashboardPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();

    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'food_orders'));
    }, [user, firestore]);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'vendors', user.uid, 'reviews'), orderBy('createdAt', 'desc'));
    }, [user, firestore]);
    
    const { data: vendor, isLoading: isVendorLoading } = useDoc<Vendor>(vendorRef);
    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
    const { data: reviews, isLoading: areReviewsLoading } = useCollection<Review>(reviewsQuery);
    
    // --- All Hooks are now above any conditional returns ---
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


    useEffect(() => {
        if (!isUserLoading && !isVendorLoading && (!user || !vendor)) {
            router.push('/vendor/login');
        }
    }, [isUserLoading, isVendorLoading, user, vendor, router]);
    
    // --- Conditional returns are now AFTER all hooks ---
    if (isUserLoading || isVendorLoading || !user || !vendor) {
        return <LoadingSpinner />;
    }
    
    const filteredOrders = orders?.filter(o => o.id !== '_init') || [];

  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col bg-background-dark font-display overflow-x-hidden text-white">
      {/* Top App Bar */}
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
                    {filteredOrders.length > 0 && 
                        <div className="absolute -top-1 -right-1 w-4 h-4 bg-primary rounded-full flex items-center justify-center text-[10px] font-bold text-white border border-background-dark">
                            {filteredOrders.length}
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
                      <p className="text-white tracking-tight text-2xl font-bold">{averageRating.toFixed(1)}</p>
                      <Star className="text-yellow-500 text-sm fill-current" />
                    </div>
                    <p className="text-white/50 text-xs">Based on {totalReviews} reviews</p>
                 </Card>
              </div>
            </section>
          </TabsContent>
          
          <TabsContent value="orders">
            <section>
                <div className="flex items-center justify-between mb-3">
                    <h2 className="text-white tracking-light text-xl font-bold leading-tight">Live Orders</h2>
                </div>
                {areOrdersLoading ? <p>Loading orders...</p> : filteredOrders.length > 0 ? (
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
          </TabsContent>

          <TabsContent value="menu">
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
                            <p className="text-primary font-bold">₣{item.price.toFixed(2)}</p>
                        </div>
                    </div>
                ))}
            </div>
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
                        <>
                        <section className="sticky top-[145px] z-20 -mx-4 px-4 py-2 bg-background-dark/95 backdrop-blur-sm">
                            <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide pb-2">
                                <Button variant="secondary" size="icon" className="shrink-0 rounded-lg bg-surface-dark border-white/10 text-white"><Settings2 /></Button>
                                <Button className="shrink-0 rounded-lg">All Reviews</Button>
                                <Button variant="secondary" className="shrink-0 whitespace-nowrap rounded-lg">Unreplied <span className="bg-red-500/20 text-primary text-[10px] font-bold px-1.5 py-0.5 rounded ml-1">3</span></Button>
                                <Button variant="secondary" className="shrink-0 rounded-lg">5 Stars</Button>
                            </div>
                            <div className="flex items-center justify-between mt-2 px-1">
                                <p className="text-white/40 text-xs font-medium uppercase tracking-wider">Sorted by: <span className="text-white">Newest First</span></p>
                                <SortAsc className="text-white/40 text-lg" />
                            </div>
                        </section>
                        <section className="flex flex-col gap-4">
                            {reviews.filter(r => r.id !== '_init').map(review => (
                                <Card key={review.id} className="bg-surface-dark p-5 border border-white/5">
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
                                    {review.item && <div className="flex gap-2 mb-4"><span className="text-[10px] px-2 py-1 rounded bg-white/5 text-white/60">{review.item}</span></div>}
                                    
                                    {review.isReply ? (
                                        <div className="bg-surface-highlight/50 rounded-lg p-3 mb-4 border-l-2 border-primary">
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="text-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1"><Utensils className="text-sm"/> You replied</span>
                                                <span className="text-[10px] text-white/30">Yesterday</span>
                                            </div>
                                            <p className="text-white/70 text-xs italic">"{review.replyContent}"</p>
                                        </div>
                                    ) : null}

                                    <div className="flex items-center gap-3 border-t border-white/5 pt-3">
                                        <Button variant={review.isReply ? 'ghost' : 'default'} size="sm" className="flex-1 text-xs">
                                            <Reply className="mr-2"/>{review.isReply ? 'Edit Reply' : 'Reply Now'}
                                        </Button>
                                        <Button variant="ghost" size="icon" className="text-white/40 hover:text-white"><MoreVertical/></Button>
                                    </div>
                                </Card>
                            ))}
                        </section>
                        <div className="flex justify-center mt-4">
                            <Button variant="link" className="text-xs font-bold text-white/40 uppercase tracking-wider hover:text-white"><Expand className="mr-2"/>Load More</Button>
                        </div>
                        </>
                    )}
                </>
            )}
           </TabsContent>
        </main>
      </Tabs>

      <Button className="fixed bottom-6 right-6 w-14 h-14 bg-primary text-white rounded-full shadow-[0_4px_20px_rgba(242,13,13,0.4)] flex items-center justify-center hover:scale-105 transition-transform z-50">
        <Plus className="text-2xl" />
      </Button>
    </div>
  );
}

    