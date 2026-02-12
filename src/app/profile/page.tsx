
'use client';

import { useUser, useAuth, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    LogOut, 
    ChevronRight, 
    User as UserIcon, 
    History, 
    Settings, 
    LifeBuoy, 
    Wallet, 
    Star, 
    CreditCard, 
    ArrowLeft, 
    Edit, 
    ShieldCheck, 
    BookOpen, 
    Crown,
    CheckCircle2,
    Moon,
    Sun,
    Activity,
    ArrowUpRight,
    ArrowDownLeft,
    TrendingUp
} from 'lucide-react';
import Link from 'next/link';
import { doc, collection, query, where, orderBy, limit, collectionGroup } from 'firebase/firestore';
import { useState, useEffect, useMemo } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import { Badge } from '@/components/ui/badge';

type UserProfile = {
  wallet?: {
    balance?: number;
    points?: number;
  };
  isVerified?: boolean;
};

type Transaction = {
    id: string;
    amount: number;
    type: string;
    details: string;
    serviceType?: string;
    transactionDate: any;
};

const StatNode = ({ title, value, icon: Icon, color }: { title: string, value: string, icon: any, color: string }) => (
    <div className="flex flex-col gap-2 rounded-[2rem] p-6 bg-card border border-border/50 shadow-sm transition-all hover:border-primary/30 group relative overflow-hidden">
        <div className="flex items-center justify-between relative z-10">
            <p className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.2em]">{title}</p>
            <div className={cn("p-2 rounded-xl bg-secondary group-hover:bg-primary/10 transition-colors", color)}>
                <Icon size={16} />
            </div>
        </div>
        <div className="flex items-baseline gap-2 relative z-10">
            <p className="text-foreground text-3xl font-black tracking-tighter">{value}</p>
        </div>
        <div className="absolute -right-2 -bottom-2 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
);

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const firestore = useFirestore();
  const [isDarkTheme, setIsDarkTheme] = useState(false);

  // 1. Fetch User Data
  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);

  // 2. Fetch Latest Transaction for the Settlement Card
  const latestTxQuery = useMemoFirebase(() => {
      if (!firestore || !user) return null;
      return query(collection(firestore, 'users', user.uid, 'transactions'), orderBy('transactionDate', 'desc'), limit(1));
  }, [firestore, user]);

  const { data: latestTx, isLoading: isTxLoading } = useCollection<Transaction>(latestTxQuery);

  // 3. Fetch Completed Missions (Rides, Food, Parcels, Bus)
  const ridesQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'rides'), where('userId', '==', user.uid), where('status', '==', 'completed')) : null, [firestore, user]);
  const foodQuery = useMemoFirebase(() => (firestore && user) ? query(collectionGroup(firestore, 'food_orders'), where('userId', '==', user.uid), where('status', '==', 'delivered')) : null, [firestore, user]);
  const parcelsQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'parcels'), where('userId', '==', user.uid), where('status', '==', 'delivered')) : null, [firestore, user]);
  const busQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'bus'), where('userId', '==', user.uid), where('status', '==', 'used')) : null, [firestore, user]);

  const { data: completedRides } = useCollection(ridesQuery);
  const { data: completedFood } = useCollection(foodQuery);
  const { data: completedParcels } = useCollection(parcelsQuery);
  const { data: completedBus } = useCollection(busQuery);

  const totalCompletedMissions = useMemo(() => {
      return (completedRides?.length || 0) + (completedFood?.length || 0) + (completedParcels?.length || 0) + (completedBus?.length || 0);
  }, [completedRides, completedFood, completedParcels, completedBus]);

  useEffect(() => {
    if (!isUserLoading && !user) router.push('/login');
    const theme = localStorage.getItem('theme') || 'light';
    setIsDarkTheme(theme === 'dark');
  }, [isUserLoading, user, router]);

  const toggleTheme = () => {
    const newTheme = isDarkTheme ? 'light' : 'dark';
    setIsDarkTheme(!isDarkTheme);
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/');
    }
  };

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    return `${names[0]?.[0] ?? ''}${names[names.length - 1]?.[0] ?? ''}`.toUpperCase();
  };

  if (isUserLoading || isProfileLoading || isTxLoading || !user) return <LoadingSpinner />;

  const lastTransaction = latestTx && latestTx.length > 0 ? latestTx[0] : null;

  return (
    <div className="flex min-h-screen flex-col bg-background font-display transition-all duration-700 max-w-7xl mx-auto w-full border-x border-border/50 shadow-2xl pb-32">
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Identity Node</span>
                <h1 className="text-xl font-black uppercase tracking-tighter leading-none text-foreground">My Profile</h1>
            </div>
        </div>
        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={toggleTheme}>
            {isDarkTheme ? <Sun className="size-5 text-amber-500" /> : <Moon className="size-5 text-primary" />}
        </Button>
      </header>

      <main className="p-6 md:p-10 lg:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            
            {/* LEFT PANE: Identity & Stats */}
            <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                <section className="flex flex-col items-center gap-8 py-10 bg-secondary/30 rounded-[3rem] border border-border/50 relative overflow-hidden group">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-primary/5 rounded-full blur-[100px] pointer-events-none"></div>
                    
                    <div className="relative group/avatar">
                        <div className="size-36 rounded-full p-1.5 border-2 border-primary/30 border-dashed animate-[spin_25s_linear_infinite] absolute inset-0"></div>
                        <Avatar className="size-36 border-4 border-background shadow-2xl relative z-10">
                            <AvatarImage src={user.photoURL ?? ''} className="object-cover" />
                            <AvatarFallback className="text-4xl font-black bg-secondary text-primary uppercase">{getInitials(user.displayName)}</AvatarFallback>
                        </Avatar>
                        <Link href="/profile/edit" className="absolute bottom-1 right-1 bg-primary text-white rounded-full size-10 shadow-xl border-4 border-background flex items-center justify-center z-20 hover:scale-110 transition-transform active:scale-95 group-hover/avatar:rotate-12">
                            <Edit size={18} />
                        </Link>
                    </div>

                    <div className="text-center space-y-3 relative z-10">
                        <h2 className="text-4xl font-black tracking-tighter uppercase text-foreground leading-none">{user.displayName || 'Horizon User'}</h2>
                        <div className="flex items-center justify-center gap-3">
                            <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary font-black uppercase text-[10px] px-4 h-7 tracking-widest">
                                {userProfile?.isVerified ? <Crown className="size-3 mr-2 fill-current" /> : <ShieldCheck className="size-3 mr-2" />}
                                {userProfile?.isVerified ? 'Elite Node' : 'Standard Node'}
                            </Badge>
                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-40">UID: {user.uid.substring(0,8).toUpperCase()}</span>
                        </div>
                    </div>
                </section>

                <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <StatNode title="Mission Log" value={totalCompletedMissions.toString()} icon={Activity} color="text-primary" />
                    <StatNode title="Rewards Pool" value={userProfile?.wallet?.points?.toLocaleString() || '0'} icon={Star} color="text-amber-500" />
                    <StatNode title="Audit Rating" value="4.9" icon={TrendingUp} color="text-emerald-500" />
                </section>

                <section className="space-y-6">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Mission Control</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Link href="/profile/wallet" className="group flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-700 shadow-sm active:scale-[0.98] overflow-hidden relative">
                            <div className="flex justify-between items-start relative z-10">
                                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-white/5">
                                    <Wallet size={28} />
                                </div>
                                <div className="text-right">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Settlement</span>
                                    <p className="text-2xl font-black tracking-tighter text-foreground">₣{userProfile?.wallet?.balance?.toLocaleString() || '0.00'}</p>
                                </div>
                            </div>
                            <div className="space-y-1 relative z-10">
                                <h4 className="font-black text-lg uppercase tracking-tighter">EataPay Wallet</h4>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                                    {lastTransaction ? `${lastTransaction.serviceType || 'Audit'}: ${lastTransaction.type === 'credit' ? '+' : '-'}₣${lastTransaction.amount.toLocaleString()}` : 'No recent financial nodes'}
                                </p>
                            </div>
                            <div className="absolute -right-4 -bottom-4 size-20 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </Link>

                        <Link href="/profile/history" className="group flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-700 shadow-sm active:scale-[0.98] overflow-hidden relative">
                            <div className="flex justify-between items-start relative z-10">
                                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-white/5">
                                    <History size={28} />
                                </div>
                                <ArrowUpRight className="size-5 text-primary opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1 group-hover:-translate-y-1" />
                            </div>
                            <div className="space-y-1 relative z-10">
                                <h4 className="font-black text-lg uppercase tracking-tighter">Mission Ledger</h4>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Complete platform-wide audit</p>
                            </div>
                            <div className="absolute -right-4 -bottom-4 size-20 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </Link>
                    </div>
                </section>
            </div>

            {/* RIGHT PANE: Config & Security */}
            <div className="lg:col-span-5 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                <section className="space-y-6">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">System Configuration</h3>
                    <div className="flex flex-col rounded-[2.5rem] bg-card border border-border/50 overflow-hidden shadow-sm">
                        <Link href="/profile/settings" className="flex items-center justify-between p-6 border-b border-border/10 group hover:bg-secondary/50 transition-all">
                            <div className="flex items-center gap-5">
                                <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground group-hover:bg-primary group-hover:text-white transition-all duration-500"><Settings size={22} /></div>
                                <div className="flex flex-col">
                                    <span className="font-black text-sm uppercase tracking-tighter">Preferences</span>
                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Theme, Notifications, Lang</span>
                                </div>
                            </div>
                            <ChevronRight className="text-muted-foreground size-5 transition-transform group-hover:translate-x-1" />
                        </Link>
                        <Link href="/profile/support" className="flex items-center justify-between p-6 border-b border-border/10 group hover:bg-secondary/50 transition-all">
                            <div className="flex items-center gap-5">
                                <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground group-hover:bg-primary group-hover:text-white transition-all duration-500"><LifeBuoy size={22} /></div>
                                <div className="flex flex-col">
                                    <span className="font-black text-sm uppercase tracking-tighter">Support Nexus</span>
                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Administrative assistance</span>
                                </div>
                            </div>
                            <ChevronRight className="text-muted-foreground size-5 transition-transform group-hover:translate-x-1" />
                        </Link>
                        <Link href="/faq" className="flex items-center justify-between p-6 group hover:bg-secondary/50 transition-all">
                            <div className="flex items-center gap-5">
                                <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground group-hover:bg-primary group-hover:text-white transition-all duration-500"><BookOpen size={22} /></div>
                                <div className="flex flex-col">
                                    <span className="font-black text-sm uppercase tracking-tighter">Documentation</span>
                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Ecosystem knowledge base</span>
                                </div>
                            </div>
                            <ChevronRight className="text-muted-foreground size-5 transition-transform group-hover:translate-x-1" />
                        </Link>
                    </div>
                </section>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-6">
                    <div className="size-14 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-inner">
                        <CheckCircle2 className="size-8 text-primary" />
                    </div>
                    <div className="space-y-2">
                        <h4 className="text-base font-black uppercase tracking-tighter">Protocol Verification</h4>
                        <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Your account is synchronized with the Eatalyft national grid. Node integrity secured by biometric audit.
                        </p>
                    </div>
                    <Button onClick={handleLogout} variant="outline" className="w-full h-14 rounded-2xl border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white shadow-sm transition-all active:scale-[0.98]">
                        <LogOut size={16} className="mr-2" /> DISCONNECT ACCOUNT
                    </Button>
                </div>

                <div className="text-center space-y-1 opacity-20 hover:opacity-40 transition-opacity">
                    <p className="text-[10px] font-black uppercase tracking-[0.4em] text-foreground">EATALYFT HORIZON v2.0.4</p>
                    <p className="text-[8px] font-bold uppercase tracking-widest text-foreground">Secure Cluster Node: AM-04</p>
                </div>
            </div>
        </div>
      </main>
      
      <BottomNav />
    </div>
  );
}
