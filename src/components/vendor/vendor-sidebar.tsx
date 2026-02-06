'use client';

import React from 'react';
import { Sidebar, SidebarTrigger, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarFooter } from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useAuth } from '@/firebase';
import Link from 'next/link';
import { LayoutDashboard, Receipt, Utensils, Star, Wallet, DollarSign, Power, User as UserIcon, Settings } from 'lucide-react';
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
      { href: '/vendor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/vendor/orders', label: 'Orders', icon: Receipt },
      { href: '/vendor/menu', label: 'Menu', icon: Utensils },
      { href: '/vendor/reviews', label: 'Reviews', icon: Star },
    ];

    const financeItems = [
        { href: '/vendor/wallet', label: 'Wallet', icon: Wallet },
        { href: '/vendor/payouts', label: 'Payouts', icon: DollarSign },
    ];
  
    return (
      <Sidebar collapsible="icon" className="border-r border-border/50 bg-[#1c2434] text-white">
        <SidebarHeader className="py-6 px-6">
          <Link href="/vendor/dashboard" className="flex items-center gap-3">
            <div className="size-10 bg-primary rounded-lg flex items-center justify-center shadow-lg shadow-primary/20">
                <span className="text-2xl font-black italic text-white">E</span>
            </div>
            <span className="text-xl font-black tracking-tighter group-data-[collapsible=icon]:hidden text-white uppercase">EATZ HUB</span>
          </Link>
        </SidebarHeader>
        <SidebarContent className="px-4">
          <SidebarMenu>
            <SidebarGroup>
                <SidebarGroupLabel className="px-4 text-[10px] font-bold uppercase tracking-[0.2em] text-[#8a99af] mb-2">Operations</SidebarGroupLabel>
                {menuItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                    <Link href={item.href} passHref>
                    <SidebarMenuButton 
                        isActive={pathname === item.href} 
                        tooltip={item.label}
                        className={cn(
                            "h-11 rounded-lg px-4 font-medium transition-all mb-1",
                            pathname === item.href ? "bg-[#333a48] text-white" : "text-[#8a99af] hover:bg-[#333a48] hover:text-white"
                        )}
                    >
                        <item.icon className="size-5" />
                        <span>{item.label}</span>
                    </SidebarMenuButton>
                    </Link>
                </SidebarMenuItem>
                ))}
            </SidebarGroup>
             <SidebarGroup className="mt-4">
                <SidebarGroupLabel className="px-4 text-[10px] font-bold uppercase tracking-[0.2em] text-[#8a99af] mb-2">Financials</SidebarGroupLabel>
                {financeItems.map(item => (
                    <SidebarMenuItem key={item.href}>
                        <Link href={item.href} passHref>
                        <SidebarMenuButton 
                            isActive={pathname.startsWith(item.href)} 
                            tooltip={item.label}
                            className={cn(
                                "h-11 rounded-lg px-4 font-medium transition-all mb-1",
                                pathname.startsWith(item.href) ? "bg-[#333a48] text-white" : "text-[#8a99af] hover:bg-[#333a48] hover:text-white"
                            )}
                        >
                            <item.icon className="size-5" />
                            <span>{item.label}</span>
                        </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                ))}
            </SidebarGroup>
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="p-4">
            <SidebarMenu>
                 <SidebarMenuItem>
                    <Link href="/vendor/profile" passHref>
                        <SidebarMenuButton 
                            isActive={pathname === '/vendor/profile'} 
                            tooltip="My Profile"
                            className="h-11 rounded-lg px-4 text-[#8a99af] hover:bg-[#333a48] hover:text-white"
                        >
                            <UserIcon className="size-5" />
                            <span>Business Profile</span>
                        </SidebarMenuButton>
                    </Link>
                 </SidebarMenuItem>
                 <SidebarMenuItem>
                    <SidebarMenuButton 
                        onClick={handleLogout} 
                        tooltip="Log Out"
                        className="h-11 rounded-lg px-4 text-destructive hover:bg-destructive/10"
                    >
                        <Power className="size-5" />
                        <span>Log Out</span>
                    </SidebarMenuButton>
                 </SidebarMenuItem>
            </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    );
};
