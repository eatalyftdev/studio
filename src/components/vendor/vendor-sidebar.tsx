'use client';

import React from 'react';
import { Sidebar, SidebarTrigger, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarFooter } from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useAuth } from '@/firebase';
import { performLogout } from '@/lib/logout';
import Link from 'next/link';
import { LayoutDashboard, Receipt, Utensils, Star, Wallet, DollarSign, Power, User as UserIcon, Settings, Activity, ShieldCheck } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { cn } from '@/lib/utils';

export default function VendorSidebar() {
    const pathname = usePathname();
    const auth = useAuth();
    const { user } = useUser();
    const router = useRouter();

    const handleLogout = async () => {
      if (auth) {
        await signOut(auth);
        router.push('/vendor/login');
      }
    };
  
    const menuItems = [
      { href: '/vendor/dashboard', label: 'Dashboard Hub', icon: LayoutDashboard },
      { href: '/vendor/orders', label: 'Order Manifests', icon: Receipt },
      { href: '/vendor/menu', label: 'Asset Architecture', icon: Utensils },
      { href: '/vendor/reviews', label: 'Trust Reports', icon: Star },
    ];

    const financeItems = [
        { href: '/vendor/wallet', label: 'Financial Ledger', icon: Wallet },
        { href: '/vendor/payouts', label: 'Settlement Hub', icon: DollarSign },
    ];
  
    return (
      <Sidebar collapsible="icon" className="border-r border-border/50 bg-sidebar text-sidebar-foreground">
        <SidebarHeader className="py-8 px-6">
          <Link href="/vendor/dashboard" className="flex items-center gap-4 group">
            <div className="size-12 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:rotate-6 transition-all duration-500">
                <span className="text-3xl font-black italic text-white">E</span>
            </div>
            <div className="flex flex-col group-data-[collapsible=icon]:hidden animate-in fade-in slide-in-from-left-2 duration-700">
                <span className="text-xl font-black tracking-tighter text-sidebar-foreground uppercase leading-none">Eatz Hub</span>
                <span className="text-[8px] font-black text-primary tracking-[0.4em] uppercase mt-1.5">Horizon Pro</span>
            </div>
          </Link>
        </SidebarHeader>

        <SidebarContent className="px-4 pt-6">
          <SidebarMenu>
            <SidebarGroup className="mb-6">
                <SidebarGroupLabel className="px-4 text-[10px] font-black uppercase tracking-[0.3em] text-sidebar-foreground/50 mb-4">Operations Manifest</SidebarGroupLabel>
                {menuItems.map((item) => (
                <SidebarMenuItem key={item.href} className="mb-1">
                    <Link href={item.href} passHref>
                    <SidebarMenuButton 
                        isActive={pathname === item.href} 
                        tooltip={item.label}
                        className={cn(
                            "h-12 rounded-xl px-4 font-bold transition-all duration-500 text-[11px] uppercase tracking-widest",
                            pathname === item.href ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        )}
                    >
                        <item.icon className={cn("size-5", pathname === item.href && "animate-pulse")} />
                        <span>{item.label}</span>
                    </SidebarMenuButton>
                    </Link>
                </SidebarMenuItem>
                ))}
            </SidebarGroup>

             <SidebarGroup>
                <SidebarGroupLabel className="px-4 text-[10px] font-black uppercase tracking-[0.3em] text-sidebar-foreground/50 mb-4">Financial Grid</SidebarGroupLabel>
                {financeItems.map(item => (
                    <SidebarMenuItem key={item.href} className="mb-1">
                        <Link href={item.href} passHref>
                        <SidebarMenuButton 
                            isActive={pathname.startsWith(item.href)} 
                            tooltip={item.label}
                            className={cn(
                                "h-12 rounded-xl px-4 font-bold transition-all duration-500 text-[11px] uppercase tracking-widest",
                                pathname.startsWith(item.href) ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            )}
                        >
                            <item.icon className={cn("size-5", pathname.startsWith(item.href) && "animate-pulse")} />
                            <span>{item.label}</span>
                        </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                ))}
            </SidebarGroup>
          </SidebarMenu>
        </SidebarContent>

        <SidebarFooter className="p-6 bg-sidebar-accent/20 mt-auto">
            <SidebarMenu className="gap-4">
                 <SidebarMenuItem>
                    <Link href="/vendor/profile" passHref>
                        <SidebarMenuButton 
                            isActive={pathname === '/vendor/profile'} 
                            tooltip="Business Profile"
                            className="h-12 rounded-xl px-4 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all font-bold uppercase tracking-widest text-[10px]"
                        >
                            <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center mr-1">
                                <UserIcon className="size-4 text-primary" />
                            </div>
                            <span>Identity Hub</span>
                        </SidebarMenuButton>
                    </Link>
                 </SidebarMenuItem>
                 <SidebarMenuItem>
                    <div className="p-4 rounded-2xl bg-sidebar-accent/30 border border-sidebar-border group-data-[collapsible=icon]:hidden">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="size-1.5 rounded-full bg-green-500 animate-pulse"></div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-green-500">Live Sync Active</span>
                        </div>
                        <p className="text-[8px] font-bold text-sidebar-foreground/50 uppercase tracking-tighter leading-relaxed">End-to-End Encrypted Terminal</p>
                    </div>
                 </SidebarMenuItem>
                 <SidebarMenuItem>
                    <button 
                        onClick={() => auth && performLogout(auth, '/vendor/login')} 
                        className="w-full flex items-center gap-4 h-12 rounded-xl px-4 text-destructive font-black uppercase tracking-[0.2em] text-[10px] hover:bg-destructive/10 transition-all"
                    >
                        <Power className="size-5" />
                        <span className="group-data-[collapsible=icon]:hidden">Disconnect Node</span>
                    </button>
                 </SidebarMenuItem>
            </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

    );
};
