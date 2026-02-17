'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { doc, collection, query, orderBy, serverTimestamp, where, updateDoc, arrayUnion } from 'firebase/firestore';
import { signOut, updateProfile } from 'firebase/auth';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { 
    Bell, 
    Settings, 
    Star, 
    Wallet, 
    Package2, 
    CheckCircle, 
    Power, 
    Receipt, 
    Bike, 
    Ship, 
    Truck, 
    ChevronRight,
    Camera,
    Loader2,
    UploadCloud,
    ShieldCheck,
    FileText,
    Activity,
    LogOut
} from 'lucide-react';
import { format } from 'date-fns';
import { Order } from '@/lib/types';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import Link from 'next/link';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';

const TransactionRow = ({ tx }: { tx: Order }) => {
    return (
        <div className="group flex flex-col gap-3 bg-card-dark rounded-xl p-4 border border-white/5 active:scale-[0.98] transition-transform">
            <div className="flex justify-between items-start">
                <div className="flex gap-3">
                    <div className="size-10 rounded-lg bg-[#492222] flex items-center justify-center shrink-0 text-primary">
                        <Receipt />
                    </div>
                    <div>
                        <h4 className="font-bold text-base leading-tight capitalize">{tx.orderType} Delivery</h4>
                        <p className="text-xs text-gray-400 mt-0.5">Order #{tx.id.substring(0, 6)} • {tx.createdAt ? format(tx.createdAt.toDate(), 'p') : ''}</p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="font-bold text-primary text-lg leading-tight">+₣ {tx.totalAmount.toFixed(2)}</p>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full mt-1 ${tx.status === 'delivered' ? 'bg-green-500/10 text-green-500' : 'bg-destructive/10 text-destructive'}`}>
                        {tx.status}
                    </span>
                </div>
            </div>
        </div>
    );
};

const VehicleIcon = ({ type }: { type: string }) => {
    switch (type) {
        case 'bike': return <Bike className="text-sm"/>;
        case 'truck': return <Truck className="text-sm"/>;
        case 'van': return <Ship className="text-sm"/>; 
        default: return <Bike className="text-sm"/>;
    }
}

type AgentProfile = {
    id: string;
    firstName: string;
    lastName: string;
    status: 'online' | 'offline';
    rating: number;
    isVerified: boolean;
    photoUrl?: string;
    documents?: string[];
    vehicleDetails: {
        type: string;
        model: string;
        licensePlate: string;
    };
    createdAt: {
        toDate: () => Date;
    };
};

export default function AgentProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const auth = useAuth();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const { activities } = useUserNotifications(user?.uid);
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

    useEffect(() => {
        const stored = localStorage.getItem('user_last_read_notif') || '0';
        setLastReadTimestamp(parseInt(stored));
    }, []);

    const hasUnread = useMemo(() => {
        return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
    }, [activities, lastReadTimestamp]);

    const agentRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agents', user.uid);
    }, [user, firestore]);
    
    const foodOrdersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        // Corrected: Querying top-level collection by agentId
        return query(collection(firestore, 'food_orders'), where('agentId', '==', user.uid), orderBy('orderDate', 'desc'));
    }, [user, firestore]);

     const parcelOrdersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        // Corrected: Correct top-level collection path
        return query(collection(firestore, 'parcels'), where('agentId', '==', user.uid), orderBy('createdAt', 'desc'));
    }, [user, firestore]);

    const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentRef);
    const { data: foodOrders, isLoading: areFoodOrdersLoading } = useCollection<Order>(foodOrdersQuery);
    const { data: parcelOrders, isLoading: areParcelOrdersLoading } = useCollection<Order>(parcelOrdersQuery);

     const { totalEarnings, totalTrips, acceptanceRate, missionLog } = useMemo(() => {
        const completedFoodOrders = foodOrders?.filter(o => o.status === 'delivered') || [];
        const completedParcelOrders = parcelOrders?.filter(p => p.status === 'delivered') || [];

        const foodEarnings = completedFoodOrders.reduce((acc, order) => acc + order.totalAmount, 0);
        const parcelEarnings = completedParcelOrders.reduce((acc, parcel) => acc + (parcel as any).price, 0);

        const allCompletedJobs = [
            ...completedFoodOrders.map(o => ({ ...o, orderType: 'food' as const })),
            ...completedParcelOrders.map(p => ({...p, totalAmount: (p as any).price, orderId: p.id, orderType: 'parcel' as const, createdAt: (p as any).createdAt }))
        ];

        const sortedMissions = allCompletedJobs.sort((a, b) => (b.createdAt?.toDate()?.getTime() || 0) - (a.createdAt?.toDate()?.getTime() || 0));

        return {
            totalEarnings: foodEarnings + parcelEarnings,
            totalTrips: allCompletedJobs.length,
            acceptanceRate: 98, 
            missionLog: sortedMissions.slice(0, 3)
        };
    }, [foodOrders, parcelOrders]);

    const handleStatusChange = (isOnline: boolean) => {
        if (!agentRef) return;
        const newStatus = isOnline ? 'online' : 'offline';
        setDocumentNonBlocking(agentRef, { status: newStatus, lastSeen: serverTimestamp() }, { merge: true });
        toast({ title: `You are now ${newStatus}` });
    };

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !agentRef || !user) return;

        const result = await uploadFile(file, 'agents');
        if (result) {
            await updateDoc(agentRef, {
                photoUrl: result.publicUrl,
                updatedAt: serverTimestamp()
            });
            const userRef = doc(firestore!, 'users', user.uid);
            await updateDoc(userRef, { photoURL: result.publicUrl });
            await updateProfile(user, { photoURL: result.publicUrl });
            toast({ title: "Avatar Synchronized" });
        }
    };

    const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !agentRef) return;

        const result = await uploadFile(file, 'agents');
        if (result) {
            await updateDoc(agentRef, {
                documents: arrayUnion(result.publicUrl),
                updatedAt: serverTimestamp()
            });
            toast({ title: "Document Synchronized", description: "Node verification manifest updated." });
        }
    };
    
    const handleLogout = async () => {
        if (auth) {
            await signOut(auth);
            router.push('/login');
        }
    };

    if (isUserLoading || isAgentLoading || areFoodOrdersLoading || areParcelOrdersLoading) {
        return <LoadingSpinner />;
    }

    if (!agent) {
        return <div className="text-center p-8">Could not load agent profile.</div>;
    }

    return (
        <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden pb-24 bg-background-dark text-white font-display antialiased">
            <header className="sticky top-0 z-50 bg-background-dark/90 backdrop-blur-md p-4 pb-2 justify-between border-b border-white/5 flex items-center">
                <h2 className="text-xl font-bold leading-tight flex-1 uppercase">Profile</h2>
                <div className="flex items-center justify-end gap-3">
                    <Button asChild variant="ghost" size="icon" className="flex items-center justify-center rounded-full size-10 hover:bg-white/10 text-white transition-colors relative">
                        <Link href="/notifications">
                            <Bell />
                            {hasUnread && (
                                <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full border border-background-dark animate-pulse"></span>
                            )}
                        </Link>
                    </Button>
                    <button className="flex items-center justify-center rounded-full size-10 hover:bg-white/10 text-white transition-colors">
                        <Settings />
                    </button>
                </div>
            </header>
            
            <main className="flex-1 overflow-y-auto no-scrollbar">
                <div className="flex flex-col w-full p-4 pt-2 gap-6">
                    <div className="flex w-full flex-col gap-4 items-center">
                        <div className="flex gap-4 flex-col items-center relative">
                            <div className="relative group/avatar">
                                <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full"></div>
                                 <Avatar className="relative h-32 w-32 border-4 border-background-dark shadow-2xl">
                                    <AvatarImage src={agent.photoUrl} alt={`${agent.firstName} ${agent.lastName}`} />
                                    <AvatarFallback className="text-4xl font-black bg-secondary text-primary">{agent.firstName?.[0]}{agent.lastName?.[0]}</AvatarFallback>
                                </Avatar>
                                 {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 z-20" />}
                                 <input type="file" id="agent-profile-photo" className="sr-only" onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
                                 <Label htmlFor="agent-profile-photo" className="absolute bottom-1 right-1 size-10 rounded-xl bg-primary text-white shadow-xl border-4 border-background-dark flex items-center justify-center z-30 hover:scale-110 transition-transform cursor-pointer">
                                    {isUploading ? <Loader2 className="animate-spin size-4" /> : <Camera className="size-4" />}
                                 </Label>
                            </div>
                            <div className="flex flex-col items-center justify-center">
                                <div className="flex items-center gap-2">
                                    <p className="text-2xl font-bold text-center">{agent.firstName} {agent.lastName}</p>
                                    <div className="bg-primary text-white text-xs font-bold px-2 py-0.5 rounded-full border-2 border-background-dark flex items-center gap-1">
                                        <span>{agent.rating.toFixed(1)}</span> <Star className="h-2.5 w-2.5 fill-current"/>
                                    </div>
                                </div>
                                <p className="text-[#cb9090] text-sm font-normal text-center mt-1">Elite Partner • Member since {agent.createdAt ? format(agent.createdAt.toDate(), 'yyyy') : ''}</p>
                            </div>
                        </div>
                    </div>
                    
                    <div className="flex gap-3 justify-center flex-wrap">
                        <div className="flex h-8 shrink-0 items-center justify-center gap-x-2 rounded-full bg-[#492222] px-4 border border-white/10">
                            <VehicleIcon type={agent.vehicleDetails.type} />
                            <p className="text-xs font-bold uppercase tracking-wide">{agent.vehicleDetails.model}</p>
                        </div>
                        <div className="flex h-8 shrink-0 items-center justify-center gap-x-2 rounded-full bg-[#492222] px-4 border border-white/10">
                            <p className="text-xs font-bold uppercase tracking-wide">{agent.vehicleDetails.licensePlate}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 bg-card-dark p-4 rounded-xl shadow-sm border border-white/5">
                        <div className="flex items-center gap-4 flex-1">
                            <div className="text-white flex items-center justify-center rounded-lg bg-primary shrink-0 size-10 shadow-[0_0_15px_rgba(242,13,13,0.4)]">
                                <Power />
                            </div>
                            <div className="flex flex-col">
                                <p className="text-base font-bold leading-none">Status</p>
                                <p className={`text-xs font-medium mt-1 ${agent.isOnline ? 'text-primary' : 'text-gray-400'}`}>{agent.isOnline ? 'READY FOR ORDERS' : 'CURRENTLY OFFLINE'}</p>
                            </div>
                        </div>
                        <div className="shrink-0">
                            <Switch checked={agent.isOnline} onCheckedChange={handleStatusChange} />
                        </div>
                    </div>

                    <section className="space-y-4">
                        <div className="flex items-center justify-between px-1">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-[#cb9090]">Document manifest</h3>
                            <Badge variant="outline" className="h-5 px-2 border-white/10 text-white/40 text-[8px] font-black uppercase">Sync Protocol</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <Label className="aspect-square rounded-[2rem] border-2 border-dashed border-white/10 bg-white/5 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-primary/30 transition-all group">
                                <input type="file" className="sr-only" onChange={handleDocUpload} accept="image/*,application/pdf" disabled={isUploading} />
                                <div className="size-12 rounded-2xl bg-white/5 flex items-center justify-center text-[#cb9090] group-hover:bg-primary group-hover:text-white transition-all">
                                    {isUploading ? <Loader2 className="animate-spin" /> : <UploadCloud size={24} />}
                                </div>
                                <span className="text-[9px] font-black uppercase tracking-widest text-white/40 group-hover:text-white transition-colors text-center px-4 leading-relaxed">Sync Proofs <br/> (ID/License)</span>
                            </Label>
                            
                            {agent.documents?.slice(0, 1).map((docUrl, i) => (
                                <div key={i} className="aspect-square rounded-[2rem] bg-white/5 border border-white/5 flex flex-col items-center justify-center gap-3 p-4">
                                    <div className="size-12 rounded-2xl bg-green-500/10 flex items-center justify-center text-green-500">
                                        <ShieldCheck size={24} />
                                    </div>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-green-500 text-center leading-relaxed">Document <br/> Logged</span>
                                </div>
                            ))}
                            
                            {(!agent.documents || agent.documents.length === 0) && (
                                <div className="aspect-square rounded-[2rem] bg-white/5 border border-white/5 flex flex-col items-center justify-center gap-3 p-4 opacity-20">
                                    <div className="size-12 rounded-2xl bg-white/5 flex items-center justify-center">
                                        <FileText size={24} />
                                    </div>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-center leading-relaxed">Awaiting <br/> Manifest</span>
                                </div>
                            )}
                        </div>
                    </section>

                    <Link href="/agent/wallet" className="flex items-center p-4 rounded-xl bg-card-dark border border-white/5 shadow-sm active:bg-white/5 transition-colors group">
                        <div className="text-white flex items-center justify-center rounded-lg bg-green-500/10 text-green-400 shrink-0 size-10">
                            <Wallet />
                        </div>
                        <div className="flex flex-col mx-4 flex-1">
                            <p className="text-base font-bold leading-none">Wallet & Payouts</p>
                            <p className="text-xs font-medium mt-1 text-gray-400">View balance and manage payouts</p>
                        </div>
                        <ChevronRight className="text-gray-400 group-hover:text-primary transition-colors" />
                    </Link>
                
                    <div className="flex gap-3 px-0 overflow-x-auto no-scrollbar pb-2">
                        <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-xl p-4 bg-card-dark border border-white/5 shadow-sm">
                            <div className="flex items-center gap-2 mb-2 text-[#cb9090]">
                                <Wallet className="h-4 w-4"/>
                                <p className="text-xs font-bold uppercase tracking-wider">Earnings</p>
                            </div>
                            <p className="text-2xl font-bold leading-tight">₣{totalEarnings.toLocaleString()}</p>
                            <p className="text-[10px] text-green-500 font-bold">+12% vs yesterday</p>
                        </div>
                        <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-xl p-4 bg-card-dark border border-white/5 shadow-sm">
                            <div className="flex items-center gap-2 mb-2 text-[#cb9090]">
                                 <Package2 className="h-4 w-4"/>
                                <p className="text-xs font-bold uppercase tracking-wider">Trips</p>
                            </div>
                            <p className="text-2xl font-bold leading-tight">{totalTrips}</p>
                            <p className="text-[10px] text-gray-400 font-medium">All time</p>
                        </div>
                         <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-xl p-4 bg-card-dark border border-white/5 shadow-sm">
                            <div className="flex items-center gap-2 mb-2 text-[#cb9090]">
                               <CheckCircle className="h-4 w-4"/>
                                <p className="text-xs font-bold uppercase tracking-wider">Accept</p>
                            </div>
                            <p className="text-2xl font-bold leading-tight text-primary">{acceptanceRate}%</p>
                            <p className="text-[10px] text-gray-400 font-medium">Elite Tier</p>
                        </div>
                    </div>

                    <div className="flex flex-col mt-2">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-bold uppercase tracking-widest text-[#cb9090]">Mission Log</h3>
                            <button className="text-xs font-bold text-primary hover:text-red-400 uppercase tracking-wide">View All</button>
                        </div>
                        {(areFoodOrdersLoading || areParcelOrdersLoading) ? (
                            <p className="text-center text-gray-400">Loading missions...</p>
                        ) : (
                            <div className="flex flex-col gap-3">
                                {missionLog && missionLog.length > 0 ? (
                                    missionLog.map(tx => <TransactionRow key={tx.id} tx={tx} />)
                                ) : (
                                    <p className="text-center text-gray-400 py-4">No recent missions found.</p>
                                )}
                            </div>
                        )}
                    </div>
                     <Button onClick={handleLogout} variant="secondary" className="w-full mt-4 bg-card-dark text-destructive font-black uppercase tracking-widest text-[10px] h-14 rounded-xl border border-white/5">
                        <LogOut className="size-4 mr-2" /> Disconnect Session
                    </Button>
                </div>
            </main>
        </div>
    );
}
