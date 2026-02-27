'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
    LayoutDashboard, 
    History, 
    Settings, 
    LogOut, 
    Zap,
    ShieldCheck,
    Activity,
    ChevronRight,
    Search,
    MessageSquare,
    List
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/firebase';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser } from '@/firebase';

export default function DispatchSidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const auth = useAuth();
    const { user } = useUser();

    const handleLogout = async () => {
        if (auth) {
            await signOut(auth);
            router.push('/admin/dispatch/login');
        }
    };

    const navItems = [
        { href: '/dispatch/dashboard', label: 'Command Hub', icon: LayoutDashboard },
        { href: '/dispatch/orders', label: 'Active Manifest', icon: List },
        { href: '/dispatch/messages', label: 'Inter-App Comms', icon: MessageSquare },
        { href: '/dispatch/history', label: 'Mission Ledger', icon: History },
        { href: '/dispatch/settings', label: 'Profile Config', icon: Settings },
    ];

    return (
        <aside className="hidden lg:flex w-72 flex-col bg-[#1c2434] text-white sticky top-0 h-screen shrink-0 overflow-hidden border-r border-white/5">
            <div className="p-8 border-b border-white/5">
                <Link href="/dispatch/dashboard" className="flex items-center gap-4 group">
                    <div className="size-12 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:rotate-6 transition-all duration-500">
                        <Zap className="text-white size-7" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="text-xl font-black tracking-tighter text-white uppercase leading-none">Dispatch</span>
                        <span className="text-[8px] font-black text-primary tracking-[0.4em] uppercase mt-1.5 opacity-60">Horizon Pro</span>
                    </div>
                </Link>
            </div>

            <nav className="flex-1 p-6 space-y-2 overflow-y-auto no-scrollbar">
                <p className="text-[9px] font-black text-white/30 uppercase tracking-[0.3em] px-4 mb-4">Operations manifest</p>
                {navItems.map((item) => {
                    const isActive = pathname === item.href;
                    return (
                        <Link 
                            key={item.label} 
                            href={item.href} 
                            className={cn(
                                "w-full flex items-center justify-between px-4 h-14 rounded-2xl font-bold uppercase tracking-widest text-[10px] transition-all group",
                                isActive ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-[#8a99af] hover:bg-[#333a48] hover:text-white"
                            )}
                        >
                            <div className="flex items-center gap-4">
                                <item.icon size={18} className={cn(isActive && "animate-pulse")} />
                                <span>{item.label}</span>
                            </div>
                            <ChevronRight className={cn("size-3 opacity-0 group-hover:opacity-100 transition-all", isActive && "opacity-100")} />
                        </Link>
                    );
                })}
            </nav>

            <div className="p-6 bg-black/20 mt-auto border-t border-white/5 space-y-6">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="size-1.5 rounded-full bg-green-500 animate-pulse shadow-[0_0_10px_rgba(34,197,94,0.6)]"></div>
                        <span className="text-[9px] font-black uppercase tracking-widest text-green-500">Grid Sync Active</span>
                    </div>
                    <p className="text-[8px] font-bold text-[#8a99af] uppercase tracking-tighter leading-relaxed">Protocol Node AM-04 active. All actions logged.</p>
                </div>

                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Avatar className="size-10 border-2 border-primary/20 p-0.5 rounded-xl">
                            <AvatarImage src={user?.photoURL || ''} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{(user?.displayName || 'D')[0]}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col min-w-0">
                            <span className="text-xs font-black truncate max-w-[100px] uppercase tracking-tighter">{user?.displayName?.split(' ')[0] || 'Admin'}</span>
                            <span className="text-[8px] font-bold text-[#8a99af] uppercase">Dispatcher</span>
                        </div>
                    </div>
                    <button onClick={handleLogout} className="size-10 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center hover:bg-destructive hover:text-white transition-all active:scale-90 shadow-sm">
                        <LogOut size={18} />
                    </button>
                </div>
            </div>
        </aside>
    );
}
