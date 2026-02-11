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
    Map, 
    Bell, 
    ArrowLeft, 
    Edit, 
    Shield, 
    Languages, 
    BookOpen, 
    Crown,
    CheckCircle2,
    Moon,
    Sun,
    Info
} from 'lucide-react';
import Link from 'next/link';
import { doc, collection, query, where } from 'firebase/firestore';
import { useState, useEffect } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { Ride } from '@/lib/types';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';

type UserProfile = {
  wallet: {
    balance?: number;
    points?: number;
  };
  isVerified?: boolean;
  role?: string;
};

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const firestore = useFirestore();
  const [isDarkTheme, setIsDarkTheme] = useState(false);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);

  const ridesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'rides'), where('userId', '==', user.uid));
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: rides, isLoading: areRidesLoading } = useCollection<Ride>(ridesQuery);
  
  const totalRides = rides ? rides.filter(r => r.id !== '_init').length : 0;

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
    const theme = localStorage.getItem('theme') || 'light';
    setIsDarkTheme(theme === 'dark');
  }, [isUserLoading, user, router]);

  const toggleTheme = () => {
    const newTheme = isDarkTheme ? 'light' : 'dark';
    setIsDarkTheme(!isDarkTheme);
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      router.push('/');
    }
  };

  if (isUserLoading || isProfileLoading || areRidesLoading || !user) {
    return <LoadingSpinner />;
  }

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };
  
  const quickActions = [
    { label: 'Settlement', href: '/profile/wallet', icon: CreditCard, detail: '₣' + (userProfile?.wallet?.balance?.toLocaleString() || '0') },
    { label: 'Star Rewards', href: '/profile/wallet', icon: Star, detail: (userProfile?.wallet?.points?.toLocaleString() || '0') + ' Pts' },
    { label: 'Mission Ledger', href: '/profile/history', icon: History, detail: 'Unified Audit' },
    { label: 'Support Nexus', href: '/profile/support', icon: LifeBuoy, detail: 'Inquiry Hub' },
  ];

  return (
    <div className="relative flex flex-col h-full min-h-screen w-full max-w-md mx-auto overflow-hidden bg-background text-foreground animate-in fade-in duration-700 shadow-2xl border-x border-border/50 transition-colors">
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md px-4 py-4 flex items-center justify-between border-b border-border/50">
        <Button variant="ghost" size="icon" className="w-10 h-10 rounded-full" onClick={() => router.back()}>
          <ArrowLeft className="size-5" />
        </Button>
        <h1 className="text-base font-black uppercase tracking-[0.2em]">Identity Core</h1>
         <Button variant="ghost" size="icon" className="w-10 h-10 rounded-full bg-secondary/50" onClick={toggleTheme}>
            {isDarkTheme ? <Sun className="size-5 text-amber-500" /> : <Moon className="size-5 text-primary" />}
        </Button>
      </header>

      <main className="flex-1 overflow-y-auto pb-32 no-scrollbar">
        <div className="px-6 pt-10 pb-6 relative overflow-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/5 rounded-full blur-[80px] -z-10"></div>
            
            <div className="flex flex-col items-center gap-6">
                <div className="relative group">
                     <div className="size-32 rounded-full p-1.5 border-2 border-primary/30 border-dashed animate-[spin_20s_linear_infinite] absolute inset-0"></div>
                     <Avatar className="size-32 border-4 border-background shadow-2xl relative z-10">
                        <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
                        <AvatarFallback className="text-4xl font-black bg-secondary text-primary">{getInitials(user.displayName)}</AvatarFallback>
                     </Avatar>
                     <Link href="/profile/edit" className="absolute bottom-1 right-1 bg-primary text-white rounded-full size-9 shadow-xl border-4 border-background flex items-center justify-center z-20 hover:scale-110 transition-transform active:scale-95">
                        <Edit className="size-4" />
                     </Link>
                </div>
                
                <div className="text-center space-y-2">
                    <h2 className="text-3xl font-black tracking-tighter uppercase">{user.displayName || 'Eatalyft User'}</h2>
                     <div className="flex items-center justify-center gap-2">
                        {userProfile?.isVerified ? (
                           <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20">
                                <Crown className="size-3 text-primary fill-primary" />
                                <span className="text-primary font-black text-[10px] uppercase tracking-widest">Horizon Elite</span>
                           </div>
                        ) : (
                            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary border border-border">
                                <CheckCircle2 className="size-3 text-muted-foreground" />
                                <span className="text-muted-foreground font-black text-[10px] uppercase tracking-widest">Standard Tier</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>

        <div className="px-6 py-4">
            <div className="grid grid-cols-3 gap-4">
                <div className="flex flex-col items-center justify-center py-4 rounded-2xl bg-secondary/30 border border-border/50 shadow-sm">
                    <span className="text-xl font-black">{totalRides}</span>
                    <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mt-1">Missions</span>
                </div>
                <div className="flex flex-col items-center justify-center py-4 rounded-2xl bg-secondary/30 border border-border/50 shadow-sm">
                    <span className="text-xl font-black">{userProfile?.wallet?.points?.toLocaleString() || 0}</span>
                    <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mt-1">Star Pts</span>
                </div>
                <div className="flex flex-col items-center justify-center py-4 rounded-2xl bg-secondary/30 border border-border/50 shadow-sm">
                    <div className="flex items-center gap-1">
                        <span className="text-xl font-black">4.9</span>
                        <Star className="text-amber-500 size-3 fill-current" />
                    </div>
                    <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mt-1">Rating</span>
                </div>
            </div>
        </div>
        
        <div className="px-6 py-6">
             <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mb-5 ml-1">Asset Control</h3>
             <div className="grid grid-cols-2 gap-4">
                {quickActions.map(action => (
                    <Link key={action.label} href={action.href} className="group flex flex-col gap-4 p-5 rounded-[1.5rem] bg-card border border-border/50 shadow-sm hover:shadow-md active:scale-[0.98] transition-all overflow-hidden relative">
                       <div className="size-11 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm">
                            <action.icon className="size-5" />
                        </div>
                        <div>
                            <p className="font-black text-sm uppercase tracking-tighter">{action.label}</p>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{action.detail}</p>
                        </div>
                        <div className="absolute -right-2 -bottom-2 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    </Link>
                ))}
             </div>
        </div>

         <div className="px-6 space-y-8 pb-10">
            <div>
                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mb-4 ml-1">System Settings</h3>
                <div className="flex flex-col rounded-[1.5rem] bg-secondary/20 border border-border/50 overflow-hidden">
                    <Link href="/profile/settings" className="flex items-center justify-between p-5 border-b border-border/10 group">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-foreground group-hover:text-primary transition-colors"><Settings className="size-5" /></div>
                            <span className="font-bold text-sm uppercase tracking-tighter">Configurations</span>
                        </div>
                        <ChevronRight className="text-muted-foreground size-4" />
                    </Link>
                    <Link href="/faq" className="flex items-center justify-between p-5 border-b border-border/10 group">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-foreground group-hover:text-primary transition-colors"><BookOpen className="size-5" /></div>
                            <span className="font-bold text-sm uppercase tracking-tighter">Documentation</span>
                        </div>
                        <ChevronRight className="text-muted-foreground size-4" />
                    </Link>
                </div>
            </div>

             <div className="pt-4 flex flex-col gap-6">
                <Button onClick={handleLogout} variant="outline" className="w-full h-14 rounded-2xl border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-xs hover:bg-destructive hover:text-white transition-all shadow-sm">
                    <LogOut className="size-4 mr-2" /> DISCONNECT ACCOUNT
                </Button>
                <div className="text-center space-y-1">
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-40">EATALYFT HORIZON v2.0.4</p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-20">Secure Cluster: Node-AM-04</p>
                </div>
            </div>
        </div>

      </main>
      <BottomNav />
    </div>
  );
}