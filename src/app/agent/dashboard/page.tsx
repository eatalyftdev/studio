
'use client';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
    CheckCircle,
    TrendingUp,
    Bell,
    Wallet,
    PersonStanding,
    Plus,
    Check,
    ChevronRight,
    Star, 
    Package,
    Hourglass,
    Phone,
    MessageSquare,
    Bolt,
    Map,
    History,
    Settings,
    Home,
    QrCode,
    Utensils,
} from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Image from 'next/image';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { doc, getDoc, serverTimestamp, collection, query, where, Timestamp } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useEffect, useState, useMemo } from 'react';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { Order } from '@/lib/types';
import { isToday } from 'date-fns';

const agentPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');
const pizzaImage = PlaceHolderImages.find(p => p.id === 'item-3b');
const mapImage = PlaceHolderImages.find(p => p.id === 'map-background');


type AgentProfile = {
  id: string;
  firstName: string;
  isVerified: boolean;
  status: 'online' | 'offline' | 'pending_approval';
  rating: number;
  photoUrl?: string;
};

type Parcel = {
    id: string;
    agentId: string;
    price: number;
    status: 'delivered';
    createdAt: { toDate: () => Date };
};


export default function AgentDashboardPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    router = useRouter();
    const { toast } = useToast();
    const [isAgent, setIsAgent] = useState<boolean | null>(null);

    const agentProfileRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, 'agents', user.uid);
    }, [firestore, user]);
    
    const ordersQuery = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return query(collection(firestore, 'agents', user.uid, 'orders'), where('status', '==', 'delivered'));
    }, [user, firestore]);

    const deliveredParcelsQuery = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return query(
            collection(firestore, 'parcels'), 
            where('agentId', '==', user.uid),
            where('status', '==', 'delivered')
        );
    }, [user, firestore]);

    const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentProfileRef);
    const { data: deliveredOrders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
    const { data: deliveredParcels, isLoading: areParcelsLoading } = useCollection<Parcel>(deliveredParcelsQuery);
    
    const { todaysEarnings, todaysTrips } = useMemo(() => {
        if (!deliveredOrders && !deliveredParcels) return { todaysEarnings: 0, todaysTrips: 0 };
        
        const todaysDeliveredOrders = deliveredOrders?.filter(order => order.createdAt && isToday(order.createdAt.toDate())) || [];
        const todaysDeliveredParcels = deliveredParcels?.filter(parcel => parcel.createdAt && isToday(parcel.createdAt.toDate())) || [];
        
        const orderEarnings = todaysDeliveredOrders.reduce((total, order) => total + order.totalAmount, 0);
        const parcelEarnings = todaysDeliveredParcels.reduce((total, parcel) => total + parcel.price, 0);

        const trips = todaysDeliveredOrders.length + todaysDeliveredParcels.length;

        return {
            todaysEarnings: orderEarnings + parcelEarnings,
            todaysTrips: trips
        };
    }, [deliveredOrders, deliveredParcels]);

    useEffect(() => {
        if (isUserLoading) return;
        if (!user) {
            router.replace('/login');
            return;
        }

        const checkRoleAndRedirect = async () => {
            if (!firestore) return;
            const agentDoc = await getDoc(doc(firestore, 'agents', user.uid));
            if (agentDoc.exists()) {
                setIsAgent(true);
            } else {
                setIsAgent(false);
                 // This check is in the layout now, but as a fallback
                router.replace('/dashboard');
            }
        };
        checkRoleAndRedirect();

    }, [user, isUserLoading, firestore, router]);

    const handleStatusChange = (isOnline: boolean) => {
        if (!agentProfileRef) return;
        const newStatus = isOnline ? 'online' : 'offline';
        setDocumentNonBlocking(agentProfileRef, { status: newStatus, lastSeen: serverTimestamp() }, { merge: true });
        toast({
            title: `You are now ${newStatus}`,
        });
    };
    
    if (isUserLoading || isAgentLoading || isAgent === null || areOrdersLoading || areParcelsLoading) {
        return <LoadingSpinner />;
    }
    
    if (!agent || !isAgent) {
        return <LoadingSpinner />;
    }

  return (
    <div className="relative flex min-h-screen w-full flex-col pb-20">
      <header className="p-5 pb-2 flex items-center justify-between sticky top-0 z-20 bg-background-dark/95 backdrop-blur-sm transition-all duration-300">
        <div className="flex items-center gap-3">
          <div className="relative">
             <Avatar className="size-10 border-2 border-surface-highlight">
                <AvatarImage src={agent.photoUrl || agentPortrait?.imageUrl} alt={agent.firstName} />
                <AvatarFallback>{agent.firstName?.[0] || 'A'}</AvatarFallback>
            </Avatar>
            {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1" />}
          </div>
          <div>
            <p className="text-xs text-white/60 font-medium">Welcome back,</p>
            <h2 className="text-lg font-bold leading-none">
              {agent.firstName}
            </h2>
          </div>
        </div>
        <button className="flex items-center justify-center size-10 rounded-full bg-surface-dark/50 hover:bg-surface-highlight transition-colors text-white relative">
            <Bell className="text-[22px]" />
            <span className="absolute top-2 right-2.5 size-2 bg-primary rounded-full"></span>
        </button>
      </header>

      <main className="flex-1 space-y-2">
        <div className="px-5 py-2">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-dark p-4 shadow-lg">
                <div className="flex flex-col">
                    <p className="text-white text-base font-bold">{agent.status === 'online' ? 'Go Offline' : 'Go Online'}</p>
                    <p className="text-white/50 text-xs font-normal">You are currently {agent.status}</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                    <input checked={agent.status === 'online'} onChange={(e) => handleStatusChange(e.target.checked)} className="sr-only peer" type="checkbox" value=""/>
                    <div className="w-12 h-7 bg-surface-highlight peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-primary"></div>
                </label>
            </div>
        </div>

        <div className="px-5 py-4">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-[#8f0606] p-6 shadow-xl shadow-primary/20">
                <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"></div>
                <div className="relative z-10 flex flex-col gap-1">
                    <div className="flex items-start justify-between">
                        <p className="text-white/80 text-sm font-medium">Today's Earnings</p>
                        <div className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 backdrop-blur-md">
                            <TrendingUp className="text-[14px] text-green-300" />
                            <span className="text-xs font-bold text-white">+12%</span>
                        </div>
                    </div>
                    <div className="flex items-baseline gap-1 mt-2">
                        <h1 className="text-4xl font-bold text-white tracking-tight">₣{todaysEarnings.toFixed(2)}</h1>
                    </div>
                    <div className="mt-4 h-1 w-full rounded-full bg-black/20 overflow-hidden">
                        <div className="h-full w-3/4 rounded-full bg-white/90 shadow-[0_0_10px_rgba(255,255,255,0.5)]"></div>
                    </div>
                    <p className="mt-2 text-xs text-white/60">Goal: ₣20,000.00</p>
                </div>
            </div>
        </div>

        <div className="px-5 pt-2 pb-4">
            <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-bold">Daily Metrics</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                    <div className="flex items-center gap-2 text-white/50">
                        <Package className="text-[20px]" />
                        <span className="text-xs font-medium uppercase tracking-wider">Trips</span>
                    </div>
                    <p className="text-xl font-bold">{todaysTrips}</p>
                </div>
                <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                    <div className="flex items-center gap-2 text-white/50">
                        <Hourglass className="text-[20px]" />
                        <span className="text-xs font-medium uppercase tracking-wider">Hours</span>
                    </div>
                    <p className="text-xl font-bold">4.5h</p>
                </div>
                <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                    <div className="flex items-center gap-2 text-white/50">
                        <Star className="text-[20px]" />
                        <span className="text-xs font-medium uppercase tracking-wider">Rating</span>
                    </div>
                    <p className="text-xl font-bold flex items-center gap-1">{agent.rating.toFixed(1)} <span className="text-yellow-500 text-sm">★</span></p>
                </div>
                <div className="flex flex-col gap-2 rounded-xl bg-surface-dark p-4 border border-white/5">
                    <div className="flex items-center gap-2 text-white/50">
                        <Bolt className="text-[20px]" />
                        <span className="text-xs font-medium uppercase tracking-wider">Energy</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <p className="text-xl font-bold">82%</p>
                        <div className="h-2 w-8 rounded-full bg-surface-highlight overflow-hidden">
                            <div className="h-full w-[82%] bg-green-500"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div className="px-5 py-2">
            <h3 className="text-lg font-bold mb-3 px-1">Active Delivery</h3>
            <div className="relative w-full rounded-2xl overflow-hidden shadow-lg border border-white/10 group">
                {mapImage && 
                    <Image src={mapImage.imageUrl} alt="Map" fill className="object-cover transition-transform duration-700 group-hover:scale-105" />
                }
                <div className="absolute inset-0 bg-background-dark/30"></div>
                <div className="absolute bottom-3 left-3 right-3 bg-surface-dark/95 backdrop-blur-md p-4 rounded-xl border border-white/10">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                            <div className="size-10 bg-primary/20 rounded-lg flex items-center justify-center text-primary">
                                <Utensils />
                            </div>
                            <div>
                                <h4 className="font-bold text-sm">Cyber Sushi</h4>
                                <p className="text-xs text-white/60">Sector 4 • 2.1km away</p>
                            </div>
                        </div>
                        <span className="bg-yellow-500/20 text-yellow-500 text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">Pick up</span>
                    </div>
                    <Button className="w-full bg-primary hover:bg-red-600 text-white font-bold py-3 rounded-lg flex items-center justify-center gap-2 text-sm transition-colors">
                        <Map className="text-[18px]" />
                        Start Navigation
                    </Button>
                </div>
            </div>
        </div>

        <div className="px-5 pt-6 pb-4">
            <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-lg font-bold">New Requests</h3>
                <span className="bg-primary/20 text-primary text-xs font-bold px-2 py-1 rounded-full">1 New</span>
            </div>
            <div className="bg-surface-dark rounded-xl p-4 border border-white/5 relative overflow-hidden">
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary"></div>
                <div className="flex justify-between items-start mb-4 pl-2">
                    <div className="flex items-center gap-3">
                        {pizzaImage &&
                            <Image src={pizzaImage.imageUrl} alt="Pizza" width={48} height={48} className="size-12 rounded-lg object-cover" />
                        }
                        <div>
                            <h4 className="font-bold">Pizza Planet</h4>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs text-white/50 flex items-center gap-1"><Map className="text-[12px]" /> 3.2km</span>
                                <span className="text-white/20">•</span>
                                <span className="text-xs text-white/50">2 items</span>
                            </div>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className="text-xl font-bold text-white">₣15.00</p>
                        <p className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Est. Earnings</p>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pl-2">
                    <Button variant="outline" className="py-2.5 rounded-lg border-white/10 text-white/60 font-medium text-sm hover:bg-white/5 transition-colors">Decline</Button>
                    <Button className="py-2.5 rounded-lg bg-primary text-white font-bold text-sm hover:bg-red-600 shadow-lg shadow-primary/20 transition-colors">Accept</Button>
                </div>
            </div>
        </div>
      </main>

    </div>
  );
}

    