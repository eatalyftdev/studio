'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
    LayoutDashboard, 
    Calendar, 
    Wallet, 
    MessageSquare, 
    Settings, 
    LogOut,
    Wrench,
    Sparkles
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth, useUser } from '@/firebase';
import { performLogout } from '@/lib/logout';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarGroup,
    SidebarGroupLabel,
} from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

const NAV_ITEMS = [
    { href: '/handyman/dashboard', label: 'Overview', icon: LayoutDashboard },
    { href: '/handyman/schedule',  label: 'Schedule', icon: Calendar },
    { href: '/handyman/wallet',    label: 'Earnings', icon: Wallet },
    { href: '/handyman/chats',     label: 'Chats',    icon: MessageSquare },
    { href: '/handyman/profile',   label: 'Identity', icon: Settings },
];

export default function HandymanSidebar() {
    const pathname = usePathname();
    const auth = useAuth();
    const { user } = useUser();

    const handleLogout = () => { if (auth) performLogout(auth, '/handyman/login'); };

    return (
        <Sidebar collapsible="icon" className="border-r border-border/50 bg-sidebar text-sidebar-foreground">
            <SidebarHeader className="py-6 px-6">
                <Link href="/handyman/dashboard" className="flex items-center gap-3 group">
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                        <Wrench className="text-white" size={24} />
                    </div>
                    <span className="text-xl font-black tracking-tighter group-data-[collapsible=icon]:hidden uppercase truncate">
                        FixHub Pro
                    </span>
                </Link>
            </SidebarHeader>

            <SidebarContent className="px-4">
                <SidebarGroup>
                    <SidebarGroupLabel className="px-4 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/50 mb-2">Main Menu</SidebarGroupLabel>
                    <SidebarMenu>
                        {NAV_ITEMS.map((item) => (
                            <SidebarMenuItem key={item.href}>
                                <Link href={item.href} passHref>
                                    <SidebarMenuButton 
                                        isActive={pathname === item.href} 
                                        tooltip={item.label}
                                        className={cn(
                                            "h-11 rounded-lg px-4 font-medium transition-all mb-1",
                                            pathname === item.href ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                        )}
                                    >
                                        <item.icon className="size-5" />
                                        <span>{item.label}</span>
                                    </SidebarMenuButton>
                                </Link>
                            </SidebarMenuItem>
                        ))}
                    </SidebarMenu>
                </SidebarGroup>
            </SidebarContent>

            <SidebarFooter className="p-4">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton 
                            className="h-11 rounded-lg px-4 font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={handleLogout}
                        >
                            <LogOut className="size-5" />
                            <span>Log Out</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
                
                <div className="mt-4 rounded-xl bg-sidebar-accent p-4 group-data-[collapsible=icon]:hidden">
                    <div className="flex items-center gap-3">
                        <Avatar className="size-8 border border-primary/20">
                            <AvatarImage src={user?.photoURL || ''} />
                            <AvatarFallback className="bg-primary text-white text-[10px] font-bold">{user?.displayName?.[0] || 'H'}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col min-w-0">
                            <span className="text-[10px] font-bold text-sidebar-accent-foreground truncate">{user?.displayName || 'Handyman'}</span>
                            <span className="text-[8px] text-sidebar-foreground/50 truncate">Verified Partner</span>
                        </div>
                    </div>
                </div>
            </SidebarFooter>
        </Sidebar>
    );
}
