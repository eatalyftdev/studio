
'use client';

import React from 'react';
import { SidebarProvider, Sidebar, SidebarTrigger, SidebarInset, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarFooter } from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useAuth } from '@/firebase';
import Link from 'next/link';
import { LayoutDashboard, Users, Car, Utensils, Package, Truck, DollarSign, Settings, Shield, Power, User as UserIcon, Send, Wrench, Sparkles, Ticket, Building, BedDouble, Mail, Star, Wallet, Receipt } from 'lucide-react';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { signOut } from 'firebase/auth';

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
      <Sidebar collapsible="icon" variant="sidebar" side="left">
        <SidebarHeader>
          <div className="flex items-center justify-between p-2">
            <div className="flex items-center gap-2">
              <Avatar>
                <AvatarImage src={user?.photoURL || ''} alt={user?.displayName || ''} />
                <AvatarFallback>{user?.displayName?.[0]}</AvatarFallback>
              </Avatar>
              <span className="text-lg font-semibold group-data-[state=collapsed]:hidden">Vendor Portal</span>
            </div>
             <SidebarTrigger className="md:flex hidden" />
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            <SidebarGroup>
                <SidebarGroupLabel>Management</SidebarGroupLabel>
                {menuItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                    <Link href={item.href} passHref>
                    <SidebarMenuButton isActive={pathname === item.href} tooltip={item.label}>
                        <item.icon />
                        <span>{item.label}</span>
                    </SidebarMenuButton>
                    </Link>
                </SidebarMenuItem>
                ))}
            </SidebarGroup>
             <SidebarGroup>
                <SidebarGroupLabel>Finance</SidebarGroupLabel>
                {financeItems.map(item => (
                    <SidebarMenuItem key={item.href}>
                        <Link href={item.href} passHref>
                        <SidebarMenuButton isActive={pathname.startsWith(item.href)} tooltip={item.label}>
                            <item.icon />
                            <span>{item.label}</span>
                        </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                ))}
            </SidebarGroup>
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>
            <SidebarMenu>
                 <SidebarMenuItem>
                    <Link href="/vendor/profile" passHref>
                        <SidebarMenuButton isActive={pathname === '/vendor/profile'} tooltip="My Profile">
                            <UserIcon />
                            <span>My Profile</span>
                        </SidebarMenuButton>
                    </Link>
                 </SidebarMenuItem>
                 <SidebarMenuItem>
                    <SidebarMenuButton onClick={handleLogout} tooltip="Log Out">
                        <Power/>
                        <span>Log Out</span>
                    </SidebarMenuButton>
                 </SidebarMenuItem>
            </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    );
};
